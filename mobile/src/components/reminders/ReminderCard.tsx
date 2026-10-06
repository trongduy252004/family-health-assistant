import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Reminder } from '../../types';
import { Button } from '../common/Button';
import { useSeniorMode } from '../../context/SeniorModeContext';
import { useNotifications } from '../../context/NotificationContext';
import { colors, spacing, borderRadius } from '../../theme';

export type ReminderCardStatus = 'completed' | 'cancelled' | 'upcoming' | 'late';

interface ReminderCardProps {
  item: Reminder;
  status: ReminderCardStatus;
  targetDate?: Date;
  selectedDate?: Date;
  onCheckIn: (status: 'completed' | 'skipped', date?: Date) => void;
  onOpenMenu: (reminder: Reminder) => void;
  onEdit?: (reminder: Reminder) => void;
}

const formatTimeHHMM = (timeStr?: string): string => {
  if (!timeStr) return '08:00';
  const match = timeStr.match(/\d{2}:\d{2}/);
  return match ? match[0] : timeStr.substring(0, 5);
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
  onEdit,
}) => {
  const { scaleFont } = useSeniorMode();
  const { triggerAlarm } = useNotifications();
  const times = item.reminder_times || [];
  const timeDisplay = formatTimeHHMM(times[0]);
  const cardTargetDate = targetDate || selectedDate;
  const isFuture = isFutureDate(cardTargetDate);

  const cleanNotes = item.notes
    ? item.notes.replace(/\[Loại:.*?\]/g, '').replace(/\[Hạn:.*?\]/g, '').trim()
    : '';

  const getReminderTypeLabel = (type: string) => {
    switch (type) {
      case 'medication':
        return '💊 Uống thuốc';
      case 'appointment':
        return '🏥 Tái khám';
      case 'vital_check':
        return '📊 Đo sinh hiệu';
      case 'vaccination':
        return '💉 Tiêm chủng';
      case 'buy_medicine':
        return '🛒 Mua thuốc';
      default:
        return `📌 ${item.custom_type_label || 'Khác'}`;
    }
  };

  const handlePressCardBody = () => {
    if (onEdit) {
      onEdit(item);
    } else {
      onOpenMenu(item);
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
    <View
      style={[
        styles.cardContainer,
        (status === 'completed' || status === 'cancelled') && styles.cardCompleted,
        status === 'late' && styles.cardLate,
      ]}
    >
      <TouchableOpacity activeOpacity={0.85} onPress={handlePressCardBody}>
        {/* HÀNG 1: Giờ + Loại lịch nhắc & Trạng thái + Menu */}
        <View style={styles.row1}>
          <View style={styles.row1Left}>
            <View style={styles.timeBadge}>
              <Text style={[styles.timeText, { fontSize: scaleFont(13) }]}>
                ⏰ {timeDisplay}
              </Text>
            </View>
            <View style={styles.typeBadge}>
              <Text style={[styles.typeText, { fontSize: scaleFont(12) }]}>
                {getReminderTypeLabel(item.reminder_type)}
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

      {/* HÀNG NÚT THAO TÁC */}
      <View style={styles.actionRow}>
        {!isFuture && (status === 'upcoming' || status === 'late') ? (
          <>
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
          </>
        ) : null}

        <TouchableOpacity
          style={styles.alarmTestBtn}
          onPress={() => {
            triggerAlarm({
              id: `alarm_${item.id}`,
              reminderId: item.id,
              title: item.title,
              time: timeDisplay,
              type: item.reminder_type as any,
              dosage: (item as any).dosage,
              instructions: cleanNotes,
            });
          }}
          activeOpacity={0.7}
        >
          <Text style={styles.alarmTestIcon}>🔔</Text>
          <Text style={styles.alarmTestText}>Chuông báo</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  cardCompleted: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
    opacity: 0.85,
  },
  cardLate: {
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
  },
  row1: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs + 2,
  },
  row1Left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexWrap: 'wrap',
    flex: 1,
  },
  timeBadge: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: borderRadius.sm,
  },
  timeText: {
    fontWeight: '700',
    color: '#4F46E5',
  },
  typeBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: borderRadius.sm,
  },
  typeText: {
    fontWeight: '600',
    color: '#475569',
  },
  row1Right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  row2: {
    marginTop: 2,
    marginBottom: 4,
  },
  titleText: {
    fontWeight: '700',
    color: colors.textPrimary,
    lineHeight: 22,
  },
  titleCompleted: {
    textDecorationLine: 'line-through',
    color: colors.textSecondary,
  },
  row3: {
    marginTop: 4,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  notesText: {
    color: colors.textSecondary,
    lineHeight: 18,
  },
  notesCompleted: {
    textDecorationLine: 'line-through',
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
    marginTop: spacing.md,
    gap: spacing.sm,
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
  alarmTestBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: borderRadius.sm,
    gap: 4,
  },
  alarmTestIcon: {
    fontSize: 14,
  },
  alarmTestText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B45309',
  },
});
