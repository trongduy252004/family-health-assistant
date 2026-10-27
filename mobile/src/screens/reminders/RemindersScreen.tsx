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
import { MemberSelectorBar } from '../../components/common/MemberSelectorBar';
import { LoadingState, EmptyState } from '../../components/common/LoadingState';
import { Button } from '../../components/common/Button';
import { AddReminderModal } from './AddReminderModal';
import { ReminderCard } from '../../components/reminders/ReminderCard';
import { FamilyModal } from '../family/FamilyModal';
import { useFamily } from '../../context/FamilyContext';
import { useSeniorMode } from '../../context/SeniorModeContext';
import { useNotifications } from '../../context/NotificationContext';
import { remindersService } from '../../api/reminders.service';
import { Reminder } from '../../types';
import { colors, typography, spacing, borderRadius } from '../../theme';
import { DrugInteractionBanner } from '../../components/common/DrugInteractionBanner';
import { getReminderDateRange, isReminderActiveOnDate } from '../../utils/datetime';
import { TreatmentRoadmapView } from '../treatment/TreatmentRoadmapView';
import { VaccineScheduleView } from '../vaccine/VaccineScheduleView';
import { vaccineService } from '../../api/vaccine.service';
import { CalendarPicker } from '../../components/common/CalendarPicker';

export type ReminderCardStatus = 'completed' | 'cancelled' | 'upcoming' | 'late';
export type StreamModule = 'daily' | 'treatment' | 'vaccine';

const DAY_NAMES = ['CHỦ NHẬT', 'THỨ HAI', 'THỨ BA', 'THỨ TƯ', 'THỨ NĂM', 'THỨ SÁU', 'THỨ BẢY'];
const DAY_SHORT_NAMES = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

// Helper format time to HH:mm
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
  const { startDate } = getReminderDateRange(item);
  if (startDate) return startDate;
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

// Helper tính toán các chấm màu sự kiện theo loại (Uống thuốc, Khám, Tiêm, Xét nghiệm)
const getEventDotsForDate = (date: Date, allReminders: Reminder[]): string[] => {
  const dots: string[] = [];
  const hasMed = allReminders.some(
    (r) => r.reminder_type === 'medication' && isReminderActiveOnDate(r, date)
  );
  if (hasMed) dots.push('#10B981'); // Xanh lá: Uống thuốc

  const hasAppt = allReminders.some(
    (r) => r.reminder_type === 'appointment' && isReminderActiveOnDate(r, date)
  );
  if (hasAppt) dots.push('#F59E0B'); // Vàng hổ phách: Khám/Tái khám

  const hasVac = allReminders.some(
    (r) => r.reminder_type === 'vaccination' && isReminderActiveOnDate(r, date)
  );
  if (hasVac) dots.push('#8B5CF6'); // Tím: Tiêm chủng

  const hasLab = allReminders.some(
    (r) => (r.reminder_type === 'vital_check' || (r.title && r.title.toLowerCase().includes('xét nghiệm'))) && isReminderActiveOnDate(r, date)
  );
  if (hasLab) dots.push('#EF4444'); // Đỏ: Xét nghiệm / Đo sinh hiệu

  return dots;
};

export const RemindersScreen: React.FC = () => {
  const { activeMember } = useFamily();
  const { refreshNotifications } = useNotifications();
  const [activeStream, setActiveStream] = useState<StreamModule>('daily');
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showFamilyModal, setShowFamilyModal] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [showDatePickerModal, setShowDatePickerModal] = useState(false);
  const [dateInputString, setDateInputString] = useState('');
  const [localStatuses, setLocalStatuses] = useState<Record<string, 'completed' | 'skipped'>>({});
  const [editingReminder, setEditingReminder] = useState<Reminder | null>(null);
  // Badge quá hạn trên tab Sổ Tiêm Chủng
  const [overdueVaccineCount, setOverdueVaccineCount] = useState(0);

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

  // Lấy số mũi quá hạn cho badge khi active member thay đổi
  useEffect(() => {
    const fetchOverdueCount = async () => {
      if (!activeMember?.memberId) {
        setOverdueVaccineCount(0);
        return;
      }
      try {
        const response = await vaccineService.getMemberSchedule(activeMember.memberId);
        const count = (response.vaccines || []).filter((v: any) => v.status === 'overdue').length;
        setOverdueVaccineCount(count);
      } catch {
        setOverdueVaccineCount(0);
      }
    };
    fetchOverdueCount();
  }, [activeMember]);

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

  const handleEditReminder = (reminder: Reminder) => {
    setEditingReminder(reminder);
    setShowAddModal(true);
  };

  const handleViewReminderDetails = (reminder: Reminder) => {
    const dateLabel = reminder.start_date || (reminder as any).startDate || 'Không có';
    const times = (reminder.reminder_times || []).map((t) => formatTimeHHMM(t)).join(', ') || 'Không có';
    const noteText = reminder.notes?.trim() || 'Không có ghi chú';

    Alert.alert(
      'Chi tiết lịch nhắc',
      `Tiêu đề: ${reminder.title}\nLoại: ${reminder.reminder_type}\nNgày bắt đầu: ${dateLabel}\nGiờ nhắc: ${times}\nGhi chú: ${noteText}`
    );
  };

  const handleDeleteReminder = async (reminder: Reminder) => {
    Alert.alert(
      'Xác nhận xóa',
      `Bạn có chắc muốn xóa lịch nhắc "${reminder.title}"?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: async () => {
            setReminders((prev) => prev.filter((r) => r.id !== reminder.id));
            try {
              await remindersService.deleteReminder(reminder.id);
              fetchReminders();
              refreshNotifications();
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
      'Tùy chọn lịch nhắc',
      `Lịch nhắc: "${reminder.title}"`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: '✏️ Chỉnh sửa lịch nhắc',
          onPress: () => handleEditReminder(reminder),
        },
        {
          text: '🛑 Kết thúc lịch nhắc',
          style: 'destructive',
          onPress: async () => handleDeleteReminder(reminder),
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

  // Lọc 1: Lịch dùng thuốc & đo sinh hiệu trong ngày hôm đó (theo điều kiện lặp lại frequency_type)
  const dailyReminders = reminders.filter((r) => {
    if (r.reminder_type === 'vaccination' || r.reminder_type === 'appointment') return false;
    return isReminderActiveOnDate(r, selectedDate);
  });

  // Lọc 2: Lịch tiêm chủng & khám bệnh trước và sau 15 ngày đã chọn
  const vaccinationReminders = reminders.filter((r) => {
    if (r.reminder_type !== 'vaccination' && r.reminder_type !== 'appointment') return false;
    const targetDate = getReminderTargetDate(r);
    // One-off events belong to exactly one calendar day. The proximity window is
    // useful for recurring reminders, but must not make a non-repeating event
    // appear on dates before or after its scheduled date.
    if ((r.frequency_type || 'daily') === 'none') {
      return isReminderActiveOnDate(r, selectedDate);
    }
    if (!isReminderActiveOnDate(r, selectedDate)) return false;
    return isWithin15Days(targetDate, selectedDate);
  });

  const formattedTodayDate = `${selectedDate.getDate()} Tháng ${selectedDate.getMonth() + 1}, ${selectedDate.getFullYear()}`;
  const dayOfWeekName = DAY_NAMES[selectedDate.getDay()];
  const formattedDayMonth = `${String(selectedDate.getDate()).padStart(2, '0')}/${String(selectedDate.getMonth() + 1).padStart(2, '0')}`;

  // Render Timeline Card cho lịch dùng thuốc & sinh hiệu hàng ngày
  const renderTimelineCard = (item: Reminder) => {
    const cardStatus = getReminderCardStatus(item, selectedDate);
    const times = item.reminder_times || [];

    return (
      <ReminderCard
        key={item.id}
        item={item}
        status={cardStatus}
        selectedDate={selectedDate}
        onCheckIn={(st, date) => handleCheckIn(item.id, times[0] || '08:00:00', st, date)}
        onOpenMenu={handleCardMenu}
        onViewDetails={handleViewReminderDetails}
        onEdit={(r) => handleEditReminder(r)}
        onDelete={handleDeleteReminder}
      />
    );
  };

  // Render Card cho Lịch Tiêm Chủng & Tái Khám
  const renderVaccinationCard = (item: Reminder) => {
    const targetDate = getReminderTargetDate(item);
    const cardStatus = getReminderCardStatus(item, targetDate);
    const times = item.reminder_times || [];

    return (
      <ReminderCard
        key={item.id}
        item={item}
        status={cardStatus}
        targetDate={targetDate}
        selectedDate={selectedDate}
        onCheckIn={(st, date) => handleCheckIn(item.id, times[0] || '08:00:00', st, date)}
        onOpenMenu={handleCardMenu}
        onViewDetails={handleViewReminderDetails}
        onEdit={(r) => handleEditReminder(r)}
        onDelete={handleDeleteReminder}
      />
    );
  };

  return (
    <View style={styles.container}>
      {/* Header tiêu đề chính */}
      <View style={styles.customHeaderContainer}>
        <View style={styles.headerTitleGroup}>
          <TouchableOpacity onPress={() => setShowFamilyModal(true)} style={styles.headerTitleRow}>
            <Text style={styles.mainTitle}>Lịch nhắc</Text>
            <Text style={styles.memberDropdownIcon}>▾</Text>
          </TouchableOpacity>
          <Text style={styles.subTitleText}>
            {activeMember ? `${activeMember.displayName} · ` : ''}{formattedTodayDate}
          </Text>
        </View>

        {activeStream === 'daily' && (
          <TouchableOpacity
            style={styles.addScheduleBtn}
            onPress={() => {
              setEditingReminder(null);
              setShowAddModal(true);
            }}
            activeOpacity={0.8}
          >
            <Text style={styles.addScheduleBtnText}>+ Thêm lịch</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Member selector bar giống các trang khác */}
      <MemberSelectorBar style={{ marginHorizontal: spacing.md, marginBottom: spacing.xs }} />

      {/* 3 PHÂN HỆ Y TẾ ĐỘC LẬP (SEPARATE STREAMS) */}
      <View style={styles.streamTabBar}>
        <TouchableOpacity
          style={[styles.streamTabBtn, activeStream === 'daily' && styles.streamTabBtnActive]}
          onPress={() => setActiveStream('daily')}
          activeOpacity={0.8}
        >
          <Text style={[styles.streamTabText, activeStream === 'daily' && styles.streamTabTextActive]}>
            ⏰ Lịch Ngày
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.streamTabBtn, activeStream === 'treatment' && styles.streamTabBtnActive]}
          onPress={() => setActiveStream('treatment')}
          activeOpacity={0.8}
        >
          <Text style={[styles.streamTabText, activeStream === 'treatment' && styles.streamTabTextActive]}>
            💊 Lộ trình
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.streamTabBtn, activeStream === 'vaccine' && styles.streamTabBtnActive]}
          onPress={() => setActiveStream('vaccine')}
          activeOpacity={0.8}
        >
          <View style={{ position: 'relative' }}>
            <Text style={[styles.streamTabText, activeStream === 'vaccine' && styles.streamTabTextActive]}>
              💉 Tiêm chủng
            </Text>
            {overdueVaccineCount > 0 && (
              <View style={styles.vaccineOverdueBadge}>
                <Text style={styles.vaccineOverdueBadgeText}>
                  {overdueVaccineCount > 9 ? '9+' : overdueVaccineCount}
                </Text>
              </View>
            )}
          </View>
        </TouchableOpacity>
      </View>

      {/* STREAM 1: LỘ TRÌNH ĐƠN THUỐC THEO ĐỢT (PRESCRIPTION ROADMAP) */}
      {activeStream === 'treatment' ? (
        <View style={styles.streamContentWrapper}>
          <TreatmentRoadmapView
            memberId={activeMember?.memberId || ''}
            memberName={activeMember?.displayName || 'Thành viên'}
          />
        </View>
      ) : activeStream === 'vaccine' ? (
        /* STREAM 2: TIÊM CHỦNG CHUẨN Y TẾ THEO ĐỘ TUỔI (STANDARD VACCINE SCHEDULE) */
        <View style={styles.streamContentWrapper}>
          <VaccineScheduleView
            memberId={activeMember?.memberId || ''}
            memberName={activeMember?.displayName || 'Thành viên'}
          />
        </View>

      ) : (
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

              {/* DẢI LỊCH TUẦN TRỰC QUAN KÈM CHẤM MÀU SỰ KIỆN (COLOR-CODED AGENDA STRIP) */}
              <View style={styles.weekStripRow}>
                {[-3, -2, -1, 0, 1, 2, 3].map((offset) => {
                  const d = new Date(selectedDate);
                  d.setDate(d.getDate() + offset);
                  const isSelected = offset === 0;
                  const isToday = getDateKey(d) === getDateKey(new Date());
                  const dayLabel = DAY_SHORT_NAMES[d.getDay()];
                  const dayDots = getEventDotsForDate(d, reminders);
                  return (
                    <TouchableOpacity
                      key={offset}
                      style={[
                        styles.weekStripDay,
                        isSelected && styles.weekStripDayActive,
                        isToday && !isSelected && styles.weekStripDayToday,
                      ]}
                      onPress={() => setSelectedDate(d)}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.weekStripDayName, isSelected && styles.weekStripDayNameActive]}>
                        {dayLabel}
                      </Text>
                      <Text style={[styles.weekStripDayNum, isSelected && styles.weekStripDayNumActive]}>
                        {d.getDate()}
                      </Text>
                      <View style={styles.eventDotsContainer}>
                        {dayDots.map((dotColor, dotIdx) => (
                          <View
                            key={dotIdx}
                            style={[
                              styles.eventDot,
                              { backgroundColor: isSelected ? '#FFFFFF' : dotColor }
                            ]}
                          />
                        ))}
                        {dayDots.length === 0 && isToday && (
                          <View style={[styles.weekStripDot, isSelected && styles.weekStripDotActive]} />
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Chú giải chấm màu theo loại sự kiện y khoa (Yêu cầu Giảng viên #6) */}
              <View style={styles.legendContainer}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#10B981' }]} />
                  <Text style={styles.legendText}>Thuốc</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#F59E0B' }]} />
                  <Text style={styles.legendText}>Khám</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#8B5CF6' }]} />
                  <Text style={styles.legendText}>Tiêm</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#EF4444' }]} />
                  <Text style={styles.legendText}>Xét nghiệm</Text>
                </View>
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
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyCardText}>Không có lịch tiêm chủng hoặc tái khám nào sắp tới.</Text>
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
      )}

      {/* Modal chọn lịch ma trận chuẩn y tế (Visual Calendar Matrix) */}
      <Modal visible={showDatePickerModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContentCard}>
            <View style={styles.modalCalendarHeader}>
              <View>
                <Text style={styles.modalHeaderTitle}>📅 Ma Trận Lịch Y Tế</Text>
                <Text style={styles.modalHeaderSub}>Chọn ngày xem chi tiết lịch thuốc & khám bệnh</Text>
              </View>
              <TouchableOpacity onPress={() => setShowDatePickerModal(false)} style={styles.modalCloseBtn}>
                <Text style={styles.modalCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            <CalendarPicker
              value={getDateKey(selectedDate)}
              onDateChange={(dateStr) => {
                const parts = dateStr.split('-');
                if (parts.length === 3) {
                  setSelectedDate(new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)));
                }
                setShowDatePickerModal(false);
              }}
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
          </View>
        </View>
      </Modal>

      <AddReminderModal
        visible={showAddModal}
        initialData={editingReminder}
        onClose={() => {
          setShowAddModal(false);
          setEditingReminder(null);
        }}
        onSuccess={() => {
          fetchReminders();
          refreshNotifications();
        }}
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
  streamTabBar: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    padding: 6,
    marginHorizontal: spacing.md,
    marginTop: 8,
    marginBottom: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  streamTabBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 8,
  },
  streamTabBtnActive: {
    backgroundColor: '#0D9488',
    shadowColor: '#0D9488',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 2,
  },
  streamTabText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  streamTabTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  vaccineOverdueBadge: {
    position: 'absolute',
    top: -6,
    right: -10,
    backgroundColor: '#EF4444',
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  vaccineOverdueBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  streamContentWrapper: {
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingTop: 8,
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
  modalCalendarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  modalCloseBtn: {
    padding: 6,
    backgroundColor: '#F1F5F9',
    borderRadius: 16,
  },
  modalCloseBtnText: {
    fontSize: 14,
    color: '#64748B',
    fontWeight: '700',
  },
  // WEEK STRIP
  weekStripRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 6,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  weekStripDay: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 2,
    borderRadius: 12,
    marginHorizontal: 2,
  },
  weekStripDayActive: {
    backgroundColor: '#0D9488',
    shadowColor: '#0D9488',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  weekStripDayToday: {
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  weekStripDayName: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 4,
  },
  weekStripDayNameActive: {
    color: '#CCFBF1',
  },
  weekStripDayNum: {
    fontSize: 15,
    fontWeight: '800',
    color: '#1E293B',
  },
  weekStripDayNumActive: {
    color: '#FFFFFF',
  },
  weekStripDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#0D9488',
    marginTop: 4,
  },
  weekStripDotActive: {
    backgroundColor: '#FFFFFF',
  },
  eventDotsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    marginTop: 4,
    minHeight: 6,
  },
  eventDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  legendContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 7,
    paddingHorizontal: 10,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  legendText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
});
