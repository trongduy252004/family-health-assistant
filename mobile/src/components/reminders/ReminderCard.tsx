import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Reminder } from '../../types';
import { Button } from '../common/Button';
import { useSeniorMode } from '../../context/SeniorModeContext';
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
  if (!timeStr) return '08:00:00';
  const matchSec = timeStr.match(/\d{2}:\d{2}:\d{2}/);
  if (matchSec) return matchSec[0];
  const match = timeStr.match(/\d{2}:\d{2}/);
  return match ? `${match[0]}:00` : timeStr;
};

const formatDateDDMMYYYY = (date: Date): string => {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${d}/${m}/${date.getFullYear()}`;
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
  const times = item.reminder_times || [];
  const timeDisplay = formatTimeHHMM(times[0]);
  const isVaccinationOrAppt = item.reminder_type === 'vaccination' || item.reminder_type === 'appointment';
  const cardTargetDate = targetDate || selectedDate;
  const isFuture = isFutureDate(cardTargetDate);
  const formattedTargetDate = formatDateDDMMYYYY(cardTargetDate);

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

  if (isVaccinationOrAppt) {
    return (
      <View
        style={[
          styles.vaccinationCard,
          (status === 'completed' || status === 'cancelled') && styles.vaccinationCardCompleted,
        ]}
      >
        <TouchableOpacity activeOpacity={0.85} onPress={handlePressCardBody}>
          <View style={styles.vaccinationHeaderRow}>
            <View style={styles.vaccinationTitleGroup}>
              <Text style={[styles.vaccinationBadgeType, { fontSize: scaleFont(12) }]}>
                {item.reminder_type === 'vaccination' ? '💉 Tiêm chủng' : '🏥 Tái khám'}
              </Text>
              <Text style={[styles.vaccinationDateBadge, { fontSize: scaleFont(12) }]}>
                {formattedTargetDate} · {timeDisplay}
              </Text>
            </View>

            <View style={styles.statusRightGroup}>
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

          <Text style={[styles.vaccinationGreenText, { fontSize: scaleFont(16) }]} numberOfLines={1}>
            {item.title}
            {item.notes ? (
              <Text style={[styles.vaccinationNotesInline, { fontSize: scaleFont(14) }]}>{` · ${item.notes}`}</Text>
            ) : null}
          </Text>

          <Text style={[styles.vaccinationDetailDateText, { fontSize: scaleFont(13) }]}>
            📅 Ngày khám/tiêm: <Text style={styles.boldText}>{formattedTargetDate}</Text> · Giờ: <Text style={styles.boldText}>{timeDisplay}</Text>
          </Text>
        </TouchableOpacity>

        {!isFuture && (status === 'upcoming' || status === 'late') ? (
          <View style={styles.actionRowVaccination}>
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
    );
  }

  return (
    <View
      style={[
        styles.timelineCard,
        (status === 'completed' || status === 'cancelled') && styles.timelineCardCompleted,
        status === 'late' && styles.timelineCardLate,
      ]}
    >
      <TouchableOpacity activeOpacity={0.85} onPress={handlePressCardBody} style={styles.timelineRow}>
        <View style={styles.timeColumn}>
          <Text style={[styles.timeText, { fontSize: scaleFont(16) }]}>{timeDisplay}</Text>
          <Text style={[styles.timeSubtext, { fontSize: scaleFont(11) }]}>
            {item.reminder_type === 'medication'
              ? 'Uống thuốc'
              : item.reminder_type === 'vital_check'
              ? 'Đo sinh hiệu'
              : 'Nhắc nhở'}
          </Text>
        </View>

        <View style={styles.contentColumn}>
          <Text
            style={[
              styles.cardTitle,
              { fontSize: scaleFont(15) },
              (status === 'completed' || status === 'cancelled') && styles.titleCompleted,
            ]}
            numberOfLines={1}
          >
            {item.title}
            {item.notes ? (
              <Text style={[styles.cardNotesInline, { fontSize: scaleFont(13) }, (status === 'completed' || status === 'cancelled') && styles.notesCompleted]}>
                {` · ${item.notes}`}
              </Text>
            ) : null}
          </Text>
        </View>

        <View style={styles.statusColumn}>
          {renderStatusBadge()}
          <TouchableOpacity
            style={styles.threeDotsBtn}
            onPress={() => onOpenMenu(item)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Text style={styles.threeDotsIcon}>⋮</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>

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
  );
};

const styles = StyleSheet.create({
  timelineCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  timelineCardCompleted: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
    opacity: 0.85,
  },
  timelineCardLate: {
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  timeColumn: {
    width: 70,
  },
  timeText: {
    fontWeight: 'bold',
    color: colors.primary,
  },
  timeSubtext: {
    color: colors.textSecondary,
    marginTop: 2,
  },
  contentColumn: {
    flex: 1,
    marginHorizontal: spacing.sm,
  },
  cardTitle: {
    fontWeight: '600',
    color: colors.textPrimary,
  },
  cardNotesInline: {
    color: colors.textSecondary,
    fontWeight: 'normal',
  },
  titleCompleted: {
    textDecorationLine: 'line-through',
    color: colors.textSecondary,
  },
  notesCompleted: {
    textDecorationLine: 'line-through',
  },
  statusColumn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  statusBadgeCompleted: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: borderRadius.sm,
  },
  statusTextCompleted: {
    color: '#059669',
    fontWeight: '600',
  },
  statusBadgeCancelled: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: borderRadius.sm,
  },
  statusTextCancelled: {
    color: '#64748B',
    fontWeight: '600',
  },
  statusBadgeUpcoming: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: borderRadius.sm,
  },
  statusTextUpcoming: {
    color: '#2563EB',
    fontWeight: '600',
  },
  statusBadgeLate: {
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 8,
    paddingVertical: 4,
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
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  threeDotsIcon: {
    fontSize: 18,
    color: '#64748B',
    fontWeight: 'bold',
  },

  // Vaccination styles
  vaccinationCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  vaccinationCardCompleted: {
    backgroundColor: '#F8FAFC',
    opacity: 0.85,
  },
  vaccinationHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  vaccinationTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  vaccinationBadgeType: {
    fontWeight: '700',
    color: colors.primary,
    backgroundColor: '#E6F4F1',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: borderRadius.sm,
  },
  vaccinationDateBadge: {
    color: colors.textSecondary,
    fontWeight: '500',
  },
  statusRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  vaccinationGreenText: {
    fontWeight: 'bold',
    color: colors.textPrimary,
    marginTop: 4,
  },
  vaccinationNotesInline: {
    color: colors.textSecondary,
    fontWeight: 'normal',
  },
  vaccinationDetailDateText: {
    color: colors.textSecondary,
    marginTop: 6,
  },
  boldText: {
    fontWeight: 'bold',
    color: colors.textPrimary,
  },
  actionRowVaccination: {
    flexDirection: 'row',
    marginTop: spacing.md,
    gap: spacing.sm,
  },
});
