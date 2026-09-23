import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  Alert,
  Modal,
  TextInput,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Header } from '../../components/common/Header';
import { LoadingState, EmptyState } from '../../components/common/LoadingState';
import { Button } from '../../components/common/Button';
import { AddReminderModal } from './AddReminderModal';
import { FamilyModal } from '../family/FamilyModal';
import { useFamily } from '../../context/FamilyContext';
import { useSeniorMode } from '../../context/SeniorModeContext';
import { useNotifications } from '../../context/NotificationContext';
import { remindersService } from '../../api/reminders.service';
import { Reminder } from '../../types';
import { colors, typography, spacing, borderRadius } from '../../theme';
import { DrugInteractionBanner } from '../../components/common/DrugInteractionBanner';

export type ReminderCardStatus = 'completed' | 'cancelled' | 'upcoming' | 'late';

const DAY_NAMES = ['CHỦ NHẬT', 'THỨ HAI', 'THỨ BA', 'THỨ TƯ', 'THỨ NĂM', 'THỨ SÁU', 'THỨ BẢY'];

// Helper format time to HH:MM only
const formatTimeHHMM = (timeStr?: string): string => {
  if (!timeStr) return '08:00';
  const match = timeStr.match(/\d{2}:\d{2}/);
  return match ? match[0] : timeStr.substring(0, 5);
};

// Helper format date to DD/MM/YYYY
const formatDateDDMMYYYY = (date: Date): string => {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();
  return `${d}/${m}/${y}`;
};

// Extract target date from reminder notes or created_at
const getReminderTargetDate = (item: Reminder): Date => {
  if (item.notes) {
    const match = item.notes.match(/(\d{2}\/\d{2}\/\d{4})|(\d{4}-\d{2}-\d{2})/);
    if (match) {
      const dateStr = match[0];
      if (dateStr.includes('/')) {
        const [d, m, y] = dateStr.split('/');
        return new Date(parseInt(y, 10), parseInt(m, 10) - 1, parseInt(d, 10));
      } else {
        return new Date(dateStr);
      }
    }
  }
  return new Date(item.created_at || Date.now());
};

// Helper format date to YYYY-MM-DD
const getDateKey = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

// Check if a date is strictly in the future compared to today
const isFutureDate = (targetDate: Date): boolean => {
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const startOfTarget = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate()).getTime();
  return startOfTarget > startOfToday;
};

// Check if a date is within +/- 15 days of base date
const isWithin15Days = (itemDate: Date, baseDate: Date): boolean => {
  const startOfDayBase = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate()).getTime();
  const startOfDayItem = new Date(itemDate.getFullYear(), itemDate.getMonth(), itemDate.getDate()).getTime();
  const diffDays = Math.abs(startOfDayItem - startOfDayBase) / (1000 * 60 * 60 * 24);
  return diffDays <= 15;
};

export const RemindersScreen: React.FC = () => {
  const { activeMember } = useFamily();
  const { refreshNotifications } = useNotifications();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showFamilyModal, setShowFamilyModal] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [showDatePickerModal, setShowDatePickerModal] = useState(false);
  const [dateInputString, setDateInputString] = useState('');
  const [localStatuses, setLocalStatuses] = useState<Record<string, 'completed' | 'skipped'>>({});

  const fetchReminders = useCallback(async () => {
    if (!activeMember?.memberId) return;
    setLoading(true);
    try {
      const data = await remindersService.getMemberReminders(activeMember.memberId);
      setReminders(data);
    } catch (e) {
      console.warn('Lỗi lấy danh sách nhắc nhở:', e);
    } finally {
      setLoading(false);
    }
  }, [activeMember]);

  useEffect(() => {
    fetchReminders();
  }, [fetchReminders]);

  useFocusEffect(
    useCallback(() => {
      fetchReminders();
    }, [fetchReminders])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchReminders();
    await refreshNotifications();
    setRefreshing(false);
  };

  const handleCheckIn = async (
    reminderId: string,
    scheduledTime: string,
    status: 'completed' | 'skipped',
    targetDate?: Date
  ) => {
    const dateToUse = targetDate || selectedDate;
    if (isFutureDate(dateToUse)) {
      Alert.alert('Thông báo', 'Chỉ có thể hoàn thành hoặc bỏ qua lịch nhắc của ngày hôm nay (hoặc ngày trong quá khứ).');
      return;
    }

    const dateKey = getDateKey(dateToUse);
    const timeClean = scheduledTime.length === 5 ? `${scheduledTime}:00` : scheduledTime;
    const fullScheduledTime = `${dateKey}T${timeClean}`;

    const localKey = `${reminderId}_${dateKey}`;
    setLocalStatuses((prev) => ({ ...prev, [localKey]: status }));

    try {
      await remindersService.logReminderAction(reminderId, fullScheduledTime, status);
      Alert.alert(
        'Thành công',
        status === 'completed' ? 'Đã ghi nhận Hoàn thành!' : 'Đã ghi nhận Đã hủy.'
      );
      fetchReminders();
      refreshNotifications();
    } catch (e: any) {
      Alert.alert('Lỗi', 'Không thể ghi nhận trạng thái nhắc nhở.');
      setLocalStatuses((prev) => {
        const next = { ...prev };
        delete next[localKey];
        return next;
      });
    }
  };

  const handleCardMenu = (reminder: Reminder) => {
    Alert.alert(
      'Xóa lịch nhắc',
      `Bạn có chắc chắn muốn xóa lịch nhắc "${reminder.title}" không?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: '🗑 Xóa lịch nhắc',
          style: 'destructive',
          onPress: async () => {
            setReminders((prev) => prev.filter((r) => r.id !== reminder.id));
            try {
              await remindersService.deleteReminder(reminder.id);
            } catch (e: any) {
              console.error('Lỗi khi xóa lịch nhắc:', e);
              Alert.alert('Lỗi', 'Không thể xóa lịch nhắc.');
              fetchReminders();
            }
          },
        },
      ]
    );
  };

  const getReminderCardStatus = (item: Reminder, cardTargetDate?: Date): ReminderCardStatus => {
    const targetDate = cardTargetDate || selectedDate;
    const dateKey = getDateKey(targetDate);
    const localKey = `${item.id}_${dateKey}`;
    const localStatus = localStatuses[localKey];
    if (localStatus === 'completed') return 'completed';
    if (localStatus === 'skipped') return 'cancelled';

    const recentLogs = item.recent_logs || [];
    const logForDate = recentLogs.find((log) => {
      const dateStr = log.scheduled_time || log.action_time;
      if (!dateStr) return false;
      const logDate = new Date(dateStr);
      if (isNaN(logDate.getTime())) return false;
      return getDateKey(logDate) === dateKey;
    });

    if (logForDate?.status === 'completed') {
      return 'completed';
    }
    if (logForDate?.status === 'skipped') {
      return 'cancelled';
    }

    const times = item.reminder_times || [];
    if (times.length === 0) return 'upcoming';

    const firstTimeStr = times[0];
    const now = new Date();
    const parts = firstTimeStr.split(':');
    const h = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);

    const scheduledToday = new Date(targetDate);
    scheduledToday.setHours(isNaN(h) ? 0 : h, isNaN(m) ? 0 : m, 0, 0);

    if (now.getTime() > scheduledToday.getTime()) {
      return 'late';
    }

    return 'upcoming';
  };

  // Navigating dates
  const changeDateByDays = (days: number) => {
    const next = new Date(selectedDate);
    next.setDate(next.getDate() + days);
    setSelectedDate(next);
  };

  const openDatePicker = () => {
    setDateInputString(formatDateDDMMYYYY(selectedDate));
    setShowDatePickerModal(true);
  };

  const applyCustomDateInput = () => {
    const parts = dateInputString.split('/');
    if (parts.length === 3) {
      const d = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      const y = parseInt(parts[2], 10);
      if (!isNaN(d) && !isNaN(m) && !isNaN(y)) {
        setSelectedDate(new Date(y, m, d));
        setShowDatePickerModal(false);
        return;
      }
    }
    Alert.alert('Ngày không hợp lệ', 'Vui lòng nhập định dạng DD/MM/YYYY (ví dụ 15/09/2026)');
  };

  // Lọc 1: Lịch dùng thuốc & đo sinh hiệu trong ngày hôm đó (ngày đã chọn)
  const dailyReminders = reminders.filter(
    (r) => r.reminder_type !== 'vaccination' && r.reminder_type !== 'appointment'
  );

  // Lọc 2: Lịch tiêm chủng & khám bệnh trước và sau 15 ngày đã chọn
  const vaccinationReminders = reminders.filter((r) => {
    if (r.reminder_type !== 'vaccination' && r.reminder_type !== 'appointment') return false;
    const targetDate = getReminderTargetDate(r);
    return isWithin15Days(targetDate, selectedDate);
  });

  const formattedTodayDate = `${selectedDate.getDate()} Tháng ${selectedDate.getMonth() + 1}, ${selectedDate.getFullYear()}`;
  const dayOfWeekName = DAY_NAMES[selectedDate.getDay()];
  const formattedDayMonth = `${String(selectedDate.getDate()).padStart(2, '0')}/${String(selectedDate.getMonth() + 1).padStart(2, '0')}`;

  // Render Timeline Card cho lịch dùng thuốc & sinh hiệu hàng ngày
  const renderTimelineCard = (item: Reminder) => {
    const times = item.reminder_times || [];
    const cardStatus = getReminderCardStatus(item, selectedDate);
    const timeDisplay = formatTimeHHMM(times[0]);
    const isFuture = isFutureDate(selectedDate);

    return (
      <View
        key={item.id}
        style={[
          styles.timelineCard,
          (cardStatus === 'completed' || cardStatus === 'cancelled') && styles.timelineCardCompleted,
          cardStatus === 'late' && styles.timelineCardLate,
        ]}
      >
        <View style={styles.timelineRow}>
          {/* Cột thời gian HH:MM bên trái */}
          <View style={styles.timeColumn}>
            <Text style={styles.timeText}>{timeDisplay}</Text>
            <Text style={styles.timeSubtext}>
              {item.reminder_type === 'medication'
                ? 'Uống thuốc'
                : item.reminder_type === 'vital_check'
                ? 'Đo sinh hiệu'
                : 'Nhắc nhở'}
            </Text>
          </View>

          {/* Cột nội dung ở giữa (Tiêu đề & Ghi chú trên 1 hàng) */}
          <View style={styles.contentColumn}>
            <Text
              style={[
                styles.cardTitle,
                (cardStatus === 'completed' || cardStatus === 'cancelled') && styles.titleCompleted,
              ]}
              numberOfLines={1}
            >
              {item.title}
              {item.notes ? (
                <Text style={[styles.cardNotesInline, (cardStatus === 'completed' || cardStatus === 'cancelled') && styles.notesCompleted]}>
                  {` · ${item.notes}`}
                </Text>
              ) : null}
            </Text>
          </View>

          {/* Cột trạng thái bên phải */}
          <View style={styles.statusColumn}>
            {cardStatus === 'completed' && (
              <View style={styles.statusBadgeCompleted}>
                <Text style={styles.statusTextCompleted}>✓ Hoàn thành</Text>
              </View>
            )}
            {cardStatus === 'cancelled' && (
              <View style={styles.statusBadgeCancelled}>
                <Text style={styles.statusTextCancelled}>✕ Đã hủy</Text>
              </View>
            )}
            {cardStatus === 'upcoming' && (
              <View style={styles.statusBadgeUpcoming}>
                <Text style={styles.statusTextUpcoming}>⏰ Sắp tới</Text>
              </View>
            )}
            {cardStatus === 'late' && (
              <View style={styles.statusBadgeLate}>
                <Text style={styles.statusTextLate}>⚠️ Trễ</Text>
              </View>
            )}

            <TouchableOpacity
              style={styles.threeDotsBtn}
              onPress={() => handleCardMenu(item)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={styles.threeDotsIcon}>⋮</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 2 nút Hoàn thành và Bỏ qua - Chỉ hiển thị nếu không phải ngày trong tương lai */}
        {!isFuture && (cardStatus === 'upcoming' || cardStatus === 'late') && (
          <View style={styles.actionRow}>
            <Button
              title="✓ Hoàn thành"
              size="sm"
              onPress={() => handleCheckIn(item.id, times[0] || '08:00:00', 'completed', selectedDate)}
              style={styles.checkInBtn}
            />
            <Button
              title="Bỏ qua"
              size="sm"
              variant="outline"
              onPress={() => handleCheckIn(item.id, times[0] || '08:00:00', 'skipped', selectedDate)}
              style={styles.skipBtn}
            />
          </View>
        )}
      </View>
    );
  };

  // Render Card cho Lịch Tiêm Chủng & Tái Khám (+/- 15 ngày, có thông tin ngày, giờ HH:MM và 2 nút bấm)
  const renderVaccinationCard = (item: Reminder) => {
    const times = item.reminder_times || [];
    const targetDate = getReminderTargetDate(item);
    const cardStatus = getReminderCardStatus(item, targetDate);
    const timeDisplay = formatTimeHHMM(times[0]);
    const formattedTargetDate = formatDateDDMMYYYY(targetDate);
    const isFuture = isFutureDate(targetDate);

    return (
      <View
        key={item.id}
        style={[
          styles.vaccinationCard,
          (cardStatus === 'completed' || cardStatus === 'cancelled') && styles.vaccinationCardCompleted,
        ]}
      >
        <View style={styles.vaccinationHeaderRow}>
          <View style={styles.vaccinationTitleGroup}>
            <Text style={styles.vaccinationBadgeType}>
              {item.reminder_type === 'vaccination' ? '💉 Tiêm chủng' : '🏥 Tái khám'}
            </Text>
            <Text style={styles.vaccinationDateBadge}>
              {formattedTargetDate} · {timeDisplay}
            </Text>
          </View>

          <View style={styles.statusRightGroup}>
            {cardStatus === 'completed' && (
              <View style={styles.statusBadgeCompleted}>
                <Text style={styles.statusTextCompleted}>✓ Hoàn thành</Text>
              </View>
            )}
            {cardStatus === 'cancelled' && (
              <View style={styles.statusBadgeCancelled}>
                <Text style={styles.statusTextCancelled}>✕ Đã hủy</Text>
              </View>
            )}
            {cardStatus === 'upcoming' && (
              <View style={styles.statusBadgeUpcoming}>
                <Text style={styles.statusTextUpcoming}>⏰ Sắp tới</Text>
              </View>
            )}
            {cardStatus === 'late' && (
              <View style={styles.statusBadgeLate}>
                <Text style={styles.statusTextLate}>⚠️ Trễ</Text>
              </View>
            )}

            <TouchableOpacity
              style={styles.threeDotsBtn}
              onPress={() => handleCardMenu(item)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={styles.threeDotsIcon}>⋮</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Tiêu đề & Ghi chú trên 1 hàng */}
        <Text style={styles.vaccinationGreenText} numberOfLines={1}>
          {item.title}
          {item.notes ? (
            <Text style={styles.vaccinationNotesInline}>{` · ${item.notes}`}</Text>
          ) : null}
        </Text>

        <Text style={styles.vaccinationDetailDateText}>
          📅 Ngày khám/tiêm: <Text style={styles.boldText}>{formattedTargetDate}</Text> · Giờ: <Text style={styles.boldText}>{timeDisplay}</Text>
        </Text>

        {/* Có 2 nút Hoàn thành và Bỏ qua - Chỉ hiển thị nếu không phải ngày trong tương lai */}
        {!isFuture && (cardStatus === 'upcoming' || cardStatus === 'late') && (
          <View style={styles.actionRowVaccination}>
            <Button
              title="✓ Hoàn thành"
              size="sm"
              onPress={() => handleCheckIn(item.id, times[0] || '08:00:00', 'completed', targetDate)}
              style={styles.checkInBtn}
            />
            <Button
              title="Bỏ qua"
              size="sm"
              variant="outline"
              onPress={() => handleCheckIn(item.id, times[0] || '08:00:00', 'skipped', targetDate)}
              style={styles.skipBtn}
            />
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* Header tiêu đề chính */}
      <View style={styles.customHeaderContainer}>
        <View style={styles.headerTitleGroup}>
          <TouchableOpacity onPress={() => setShowFamilyModal(true)} style={styles.headerTitleRow}>
            <Text style={styles.mainTitle}>Lịch y tế</Text>
            <Text style={styles.memberDropdownIcon}>▾</Text>
          </TouchableOpacity>
          <Text style={styles.subTitleText}>
            {activeMember ? `${activeMember.displayName} · ` : ''}{formattedTodayDate}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.addScheduleBtn}
          onPress={() => setShowAddModal(true)}
          activeOpacity={0.8}
        >
          <Text style={styles.addScheduleBtnText}>+ Thêm lịch</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollBody}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#129477']} />
        }
      >
        {loading && !refreshing ? (
          <LoadingState message="Đang tải lịch y tế..." />
        ) : (
          <>
            {/* Lịch dùng thuốc hàng ngày (Daily Schedule) */}
            <View style={styles.sectionContainer}>
              <View style={styles.dateHeaderRow}>
                <TouchableOpacity style={styles.dateNavBtn} onPress={() => changeDateByDays(-1)}>
                  <Text style={styles.dateNavBtnText}>‹</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.dateCenterBtn} onPress={openDatePicker}>
                  <Text style={styles.dateHeaderTitle}>
                    {dayOfWeekName} · {formattedDayMonth}
                  </Text>
                  <Text style={styles.editDateIcon}> ✏️</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.dateNavBtn} onPress={() => changeDateByDays(1)}>
                  <Text style={styles.dateNavBtnText}>›</Text>
                </TouchableOpacity>
              </View>

              {/* BIG UPDATE: Cảnh báo Tương tác Thuốc Tự động (Medisafe Engine) */}
              <DrugInteractionBanner
                medicationNames={reminders
                  .filter((r) => r.reminder_type === 'medication')
                  .map((r) => r.title)}
              />

              {dailyReminders.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyCardText}>Không có lịch dùng thuốc & đo chỉ số trong ngày {formattedDayMonth}.</Text>
                </View>
              ) : (
                dailyReminders.map(renderTimelineCard)
              )}

            </View>

            {/* Mục lịch tiêm chủng & tái khám (+/- 15 ngày) */}
            <View style={styles.sectionContainer}>
              <View style={styles.sectionTitleRow}>
                <Text style={styles.sectionTitle}>Lịch tiêm chủng & tái khám</Text>
                <Text style={styles.sectionSubBadge}>±15 ngày</Text>
              </View>

              {vaccinationReminders.length > 0 ? (
                vaccinationReminders.map(renderVaccinationCard)
              ) : (
                <View style={styles.vaccinationCard}>
                  <View style={styles.vaccinationHeaderRow}>
                    <Text style={styles.vaccinationBadgeType}>🏥 Tái khám / Tiêm chủng</Text>
                    <Text style={styles.vaccinationDateBadge}>05/09 · 09:30</Text>
                  </View>
                  <Text style={styles.vaccinationGreenText}>05/09 · Tái khám tim mạch</Text>
                  <Text style={styles.vaccinationDetailDateText}>
                    📅 Ngày khám: <Text style={styles.boldText}>05/09/2026</Text> · Giờ: <Text style={styles.boldText}>09:30</Text>
                  </Text>
                </View>
              )}
            </View>

            {/* Chân trang (Footer) */}
            <View style={styles.footerNotificationCard}>
              <Text style={styles.footerBellIcon}>🔔</Text>
              <Text style={styles.footerNotificationText}>Nhắc trước 1 ngày</Text>
            </View>
          </>
        )}
      </ScrollView>

      {/* Modal chỉnh sửa ngày tháng xem lịch */}
      <Modal visible={showDatePickerModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContentCard}>
            <Text style={styles.modalHeaderTitle}>Chọn ngày xem lịch y tế</Text>
            <Text style={styles.modalHeaderSub}>Nhập ngày theo định dạng DD/MM/YYYY:</Text>

            <TextInput
              style={styles.dateInput}
              value={dateInputString}
              onChangeText={setDateInputString}
              placeholder="15/09/2026"
              keyboardType="numbers-and-punctuation"
            />

            <View style={styles.quickDateRow}>
              <TouchableOpacity
                style={styles.quickDateChip}
                onPress={() => {
                  setSelectedDate(new Date());
                  setShowDatePickerModal(false);
                }}
              >
                <Text style={styles.quickDateChipText}>Hôm nay</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.quickDateChip}
                onPress={() => {
                  const tom = new Date();
                  tom.setDate(tom.getDate() + 1);
                  setSelectedDate(tom);
                  setShowDatePickerModal(false);
                }}
              >
                <Text style={styles.quickDateChipText}>Ngày mai</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.quickDateChip}
                onPress={() => {
                  const yes = new Date();
                  yes.setDate(yes.getDate() - 1);
                  setSelectedDate(yes);
                  setShowDatePickerModal(false);
                }}
              >
                <Text style={styles.quickDateChipText}>Hôm qua</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.modalActionRow}>
              <Button
                title="Hủy"
                variant="outline"
                size="sm"
                onPress={() => setShowDatePickerModal(false)}
                style={styles.modalCancelBtn}
              />
              <Button
                title="Áp dụng"
                size="sm"
                onPress={applyCustomDateInput}
                style={styles.modalApplyBtn}
              />
            </View>
          </View>
        </View>
      </Modal>

      <AddReminderModal
        visible={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSuccess={() => fetchReminders()}
      />
      <FamilyModal visible={showFamilyModal} onClose={() => setShowFamilyModal(false)} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  // HEADER STYLES
  customHeaderContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: 54,
    paddingBottom: spacing.md,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerTitleGroup: {
    flex: 1,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  mainTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.5,
  },
  memberDropdownIcon: {
    fontSize: 16,
    color: '#64748B',
    marginLeft: 6,
  },
  subTitleText: {
    fontSize: 13,
    color: '#94A3B8',
    marginTop: 2,
    fontWeight: '500',
  },
  addScheduleBtn: {
    backgroundColor: '#E8F5E9',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#C8E6C9',
  },
  addScheduleBtnText: {
    color: '#15803D',
    fontSize: 14,
    fontWeight: '700',
  },
  // BODY & SCROLL
  scrollBody: {
    flex: 1,
    backgroundColor: '#FAFAFA',
  },
  scrollContent: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    paddingBottom: 40,
  },
  sectionContainer: {
    marginBottom: 24,
  },
  // DATE HEADER WITH NAV ARROWS
  dateHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  dateNavBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateNavBtnText: {
    fontSize: 20,
    fontWeight: '700',
    color: '#334155',
    lineHeight: 22,
  },
  dateCenterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dateHeaderTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  editDateIcon: {
    fontSize: 14,
    color: '#15803D',
  },
  // TIMELINE CARDS
  timelineCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  timelineCardCompleted: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
    shadowOpacity: 0,
    elevation: 0,
  },
  timelineCardLate: {
    borderColor: '#FECACA',
    backgroundColor: '#FFF5F5',
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  timeColumn: {
    width: 56,
    marginRight: 10,
  },
  timeText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  timeSubtext: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
    fontWeight: '500',
  },
  contentColumn: {
    flex: 1,
    paddingRight: 6,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1E293B',
    lineHeight: 20,
  },
  titleCompleted: {
    color: '#94A3B8',
    textDecorationLine: 'line-through',
  },
  cardNotes: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
    lineHeight: 18,
  },
  notesCompleted: {
    color: '#CBD5E1',
  },
  statusColumn: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusBadgeCompleted: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statusTextCompleted: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  statusBadgeCancelled: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statusTextCancelled: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  statusBadgeUpcoming: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  statusTextUpcoming: {
    fontSize: 11,
    fontWeight: '700',
    color: '#D97706',
  },
  statusBadgeLate: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  statusTextLate: {
    fontSize: 11,
    fontWeight: '700',
    color: '#DC2626',
  },
  threeDotsBtn: {
    marginLeft: 6,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  threeDotsIcon: {
    fontSize: 18,
    fontWeight: '700',
    color: '#94A3B8',
  },
  actionRow: {
    flexDirection: 'row',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    justifyContent: 'flex-end',
  },
  checkInBtn: {
    backgroundColor: '#129477',
    borderRadius: 10,
    paddingHorizontal: 14,
    height: 34,
    marginRight: 8,
  },
  skipBtn: {
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 34,
    borderColor: '#CBD5E1',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  emptyCardText: {
    fontSize: 14,
    color: '#94A3B8',
  },
  // MỤC LỊCH TIÊM CHỦNG & TÁI KHÁM
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  sectionSubBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
    backgroundColor: '#E8F5E9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  vaccinationCard: {
    backgroundColor: '#E8F5E9',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#C8E6C9',
    marginBottom: 12,
  },
  vaccinationCardCompleted: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  vaccinationHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  vaccinationTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  vaccinationBadgeType: {
    fontSize: 12,
    fontWeight: '700',
    color: '#15803D',
    marginRight: 8,
  },
  vaccinationDateBadge: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  vaccinationGreenText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#15803D',
    marginBottom: 6,
  },
  vaccinationDetailDateText: {
    fontSize: 13,
    color: '#334155',
    marginBottom: 4,
  },
  boldText: {
    fontWeight: '800',
    color: '#0F172A',
  },
  vaccinationNotesText: {
    fontSize: 13,
    color: '#64748B',
    marginBottom: 8,
  },
  cardNotesInline: {
    fontSize: 13,
    fontWeight: '400',
    color: '#64748B',
  },
  vaccinationNotesInline: {
    fontSize: 13,
    fontWeight: '500',
    color: '#475569',
  },
  actionRowVaccination: {
    flexDirection: 'row',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(200, 230, 201, 0.6)',
    justifyContent: 'flex-end',
  },
  // FOOTER NOTIFICATION CARD
  footerNotificationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF3E0',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: '#FFE0B2',
    marginTop: 8,
  },
  footerBellIcon: {
    fontSize: 16,
    marginRight: 8,
  },
  footerNotificationText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#E65100',
  },
  // DATE PICKER MODAL STYLES
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalContentCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 5,
  },
  modalHeaderTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 4,
  },
  modalHeaderSub: {
    fontSize: 13,
    color: '#64748B',
    marginBottom: 14,
  },
  dateInput: {
    height: 46,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 16,
    fontWeight: '600',
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
    marginBottom: 14,
  },
  quickDateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  quickDateChip: {
    flex: 1,
    backgroundColor: '#E8F5E9',
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
    marginHorizontal: 3,
    borderWidth: 1,
    borderColor: '#C8E6C9',
  },
  quickDateChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#15803D',
  },
  modalActionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  modalCancelBtn: {
    marginRight: 8,
    width: 80,
  },
  modalApplyBtn: {
    width: 100,
    backgroundColor: '#129477',
  },
});
