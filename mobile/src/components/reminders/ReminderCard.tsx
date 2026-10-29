import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Reminder } from '../../types';
import { Button } from '../common/Button';
import { SwipeableItem } from '../common/SwipeableItem';
import { useSeniorMode } from '../../context/SeniorModeContext';
import { colors, spacing, borderRadius } from '../../theme';
import { getReminderDateRange } from '../../utils/datetime';

export type ReminderCardStatus = 'completed' | 'cancelled' | 'upcoming' | 'late';

interface ReminderCardProps {
  item: Reminder;
  status: ReminderCardStatus;
  targetDate?: Date;
  selectedDate?: Date;
  onCheckIn: (status: 'completed' | 'skipped', date?: Date) => void;
  onOpenMenu: (reminder: Reminder, targetDate?: Date) => void;
  onViewDetails?: (reminder: Reminder) => void;
  onEdit?: (reminder: Reminder) => void;
  onDelete?: (reminder: Reminder) => void;
}

const formatTimeHHMM = (timeStr?: string): string => {
  if (!timeStr) return '08:00';
  const match = timeStr.match(/\d{2}:\d{2}/);
  return match ? match[0] : timeStr.substring(0, 5);
};

const formatReminderDateVN = (dateInput?: string | Date): string => {
  if (!dateInput) return '';
  let d: Date;
  if (dateInput instanceof Date) {
    d = dateInput;
  } else {
    const clean = dateInput.split('T')[0];
    const parts = clean.split('-').map(Number);
    if (parts.length === 3) {
      d = new Date(parts[0], parts[1] - 1, parts[2]);
    } else {
      d = new Date(dateInput);
    }
  }
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};

const isFutureDate = (date: Date): boolean => {
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  return startTarget > startToday;
};

export const ReminderCard: React.FC<ReminderCardProps> = ({
  item,
  status,
  targetDate,
  selectedDate = new Date(),
  onCheckIn,
  onOpenMenu,
  onViewDetails,
  onEdit,
  onDelete,
}) => {
  const { scaleFont } = useSeniorMode();
  const times = item.reminder_times || [];
  const timeDisplay = formatTimeHHMM(times[0]);
  const cardTargetDate = targetDate || selectedDate;
  const isFuture = isFutureDate(cardTargetDate);

  const isCheckupOrAppointment = item.reminder_type === 'checkup' || item.reminder_type === 'appointment';
  const { startDate: parsedStartDate } = getReminderDateRange(item);
  const rawDate = item.start_date || parsedStartDate || targetDate || cardTargetDate;
  const displayDateStr = formatReminderDateVN(rawDate);

  const cleanNotes = item.notes
    ? item.notes.replace(/\[Loại:.*?\]/g, '').replace(/\[Hạn:.*?\]/g, '').trim()
    : '';

  const getReminderTypeInfo = (type: string) => {
    switch (type) {
      case 'medication':
        return { label: '💊 Uống thuốc', color: '#059669', bg: '#ECFDF5' };
      case 'checkup':
      case 'appointment':
        return { label: '🩺 Khám bệnh', color: '#D97706', bg: '#FEF3C7' };
      case 'vital_check':
        return { label: '📊 Đo chỉ số', color: '#DC2626', bg: '#FEE2E2' };
      default:
        return { label: `📌 ${item.custom_type_label || 'Khác'}`, color: '#7E22CE', bg: '#F3E8FF' };
    }
  };

  const renderStatusBadge = () => {
    if (status === 'completed') {
      return (
        <View style={styles.statusBadgeCompleted}>
          <Text style={[styles.statusTextCompleted, { fontSize: scaleFont(12) }]}>✓ Hoàn thành</Text>
        </View>
      );
    }
    if (status === 'cancelled') {
      return (
        <View style={styles.statusBadgeCancelled}>
          <Text style={[styles.statusTextCancelled, { fontSize: scaleFont(12) }]}>✕ Đã hủy</Text>
        </View>
      );
    }
    if (status === 'upcoming') {
      return (
        <View style={styles.statusBadgeUpcoming}>
          <Text style={[styles.statusTextUpcoming, { fontSize: scaleFont(12) }]}>⏰ Sắp tới</Text>
        </View>
      );
    }
    if (status === 'late') {
      return (
        <View style={styles.statusBadgeLate}>
          <Text style={[styles.statusTextLate, { fontSize: scaleFont(12) }]}>⚠️ Trễ</Text>
        </View>
      );
    }
    return null;
  };

  return (
    <SwipeableItem
      wrapperStyle={styles.swipeWrapper}
      mode="complete"
      disabled={isFuture || status === 'completed'}
      completeLabel="Hoàn thành"
      onComplete={() => {
        onCheckIn('completed', cardTargetDate);
      }}
    >
      <View
        style={[
          styles.cardContainer,
          status === 'completed' && styles.cardCompleted,
          status === 'cancelled' && styles.cardSkipped,
          status === 'late' && styles.cardLate,
        ]}
      >
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => {
          if (onEdit) {
            onEdit(item);
          } else {
            onOpenMenu(item);
          }
        }}
      >
        {/* HÀNG 1: Giờ + Loại lịch nhắc & Trạng thái + Menu */}
        <View style={styles.row1}>
          <View style={styles.row1Left}>
            <View style={styles.timeBadge}>
              <Text style={[styles.timeText, { fontSize: scaleFont(13) }]}>
                ⏰ {timeDisplay}
              </Text>
            </View>

            {/* Nếu là lịch nhắc khám bệnh: Hiển thị thêm Badge ngày tháng */}
            {isCheckupOrAppointment && displayDateStr ? (
              <View style={styles.dateBadge}>
                <Text style={[styles.dateBadgeText, { fontSize: scaleFont(12) }]}>
                  📅 {displayDateStr}
                </Text>
              </View>
            ) : null}

            <View style={[styles.typeBadge, { backgroundColor: getReminderTypeInfo(item.reminder_type).bg }]}>
              <Text style={[styles.typeText, { color: getReminderTypeInfo(item.reminder_type).color, fontSize: scaleFont(12) }]}>
                {getReminderTypeInfo(item.reminder_type).label}
              </Text>
            </View>
          </View>

          <View style={styles.row1Right}>
            {renderStatusBadge()}
            <TouchableOpacity
              style={styles.threeDotsBtn}
              onPress={() => onOpenMenu(item)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={styles.threeDotsIcon}>⋮</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* HÀNG 2: Tiêu đề */}
        <View style={styles.row2}>
          <Text
            style={[
              styles.titleText,
              { fontSize: scaleFont(16) },
              (status === 'completed' || status === 'cancelled') && styles.titleCompleted,
            ]}
            numberOfLines={2}
          >
            {item.title}
          </Text>
        </View>

        {/* HÀNG BỔ SUNG CHO LỊCH KHÁM BỆNH: Dòng ngày khám rõ ràng */}
        {isCheckupOrAppointment && displayDateStr ? (
          <View style={styles.appointmentDateBox}>
            <Text style={[styles.appointmentDateText, { fontSize: scaleFont(12.5) }]}>
              🗓️ Ngày khám: <Text style={styles.appointmentDateBold}>{displayDateStr}</Text>
            </Text>
          </View>
        ) : null}

        {/* HÀNG 3: Chú thích */}
        {cleanNotes ? (
          <View style={styles.row3}>
            <Text
              style={[
                styles.notesText,
                { fontSize: scaleFont(13) },
                (status === 'completed' || status === 'cancelled') && styles.notesCompleted,
              ]}
              numberOfLines={3}
            >
              📝 {cleanNotes}
            </Text>
          </View>
        ) : null}
      </TouchableOpacity>

      {/* HÀNG NÚT THAO TÁC - Chỉ hiển thị khi cần thao tác, không chiếm khoảng trống khi đã hoàn thành/bỏ qua */}
      {!isFuture && (status === 'upcoming' || status === 'late') ? (
        <View style={styles.actionRow}>
          <Button
            title="✓ Hoàn thành"
            size="sm"
            onPress={() => onCheckIn('completed', cardTargetDate)}
            style={styles.checkInBtn}
          />
          <Button
            title="Bỏ qua"
            size="sm"
            variant="outline"
            onPress={() => onCheckIn('skipped', cardTargetDate)}
            style={styles.skipBtn}
          />
        </View>
      ) : null}
      </View>
    </SwipeableItem>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.md,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  swipeWrapper: {
    marginBottom: 6,
  },
  cardCompleted: {
    backgroundColor: '#F0FDF4', // Màu xanh nhẹ
    borderColor: '#86EFAC',
  },
  cardSkipped: {
    backgroundColor: '#F1F5F9', // Màu xám nhẹ
    borderColor: '#CBD5E1',
  },
  cardLate: {
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
  },
  row1: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 3,
  },
  row1Left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
    flex: 1,
  },
  timeBadge: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: borderRadius.sm,
  },
  timeText: {
    fontWeight: '700',
    color: '#4F46E5',
  },
  dateBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  dateBadgeText: {
    fontWeight: '700',
    color: '#D97706',
  },
  typeBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: borderRadius.sm,
  },
  typeText: {
    fontWeight: '600',
    color: '#475569',
  },
  row1Right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  row2: {
    marginTop: 1,
    marginBottom: 2,
  },
  appointmentDateBox: {
    marginTop: 3,
    marginBottom: 3,
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: '#FEF3C7',
  },
  appointmentDateText: {
    color: '#92400E',
    fontWeight: '500',
  },
  appointmentDateBold: {
    fontWeight: '700',
    color: '#B45309',
  },
  titleText: {
    fontWeight: '700',
    color: colors.textPrimary,
    lineHeight: 20,
  },
  titleCompleted: {
    color: colors.textSecondary,
  },
  row3: {
    marginTop: 2,
    paddingTop: 2,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  notesText: {
    color: colors.textSecondary,
    lineHeight: 16,
  },
  notesCompleted: {
    color: '#94A3B8',
  },
  statusBadgeCompleted: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: borderRadius.sm,
  },
  statusTextCompleted: {
    color: '#059669',
    fontWeight: '600',
  },
  statusBadgeCancelled: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: borderRadius.sm,
  },
  statusTextCancelled: {
    color: '#64748B',
    fontWeight: '600',
  },
  statusBadgeUpcoming: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: borderRadius.sm,
  },
  statusTextUpcoming: {
    color: '#2563EB',
    fontWeight: '600',
  },
  statusBadgeLate: {
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: borderRadius.sm,
  },
  statusTextLate: {
    color: '#DC2626',
    fontWeight: '600',
  },
  actionRow: {
    flexDirection: 'row',
    marginTop: 8,
    gap: 8,
  },
  checkInBtn: {
    flex: 1,
  },
  skipBtn: {
    flex: 1,
  },
  threeDotsBtn: {
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  threeDotsIcon: {
    fontSize: 18,
    color: '#64748B',
    fontWeight: 'bold',
  },
});
