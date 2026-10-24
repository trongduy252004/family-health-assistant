import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import { useSeniorMode } from '../../context/SeniorModeContext';

export interface PillItem {
  id: string;
  name: string;
  dosage: string;
  instruction: string;
  type: 'capsule' | 'tablet' | 'syrup';
  taken: boolean;
}

interface VisualPillBoxProps {
  memberName?: string;
  onNavigateToReminders?: () => void;
}

export const VisualPillBoxWidget: React.FC<VisualPillBoxProps> = ({
  memberName = 'Gia đình',
  onNavigateToReminders,
}) => {
  const { scaleFont } = useSeniorMode();
  const [activeSlot, setActiveSlot] = useState<'morning' | 'noon' | 'afternoon' | 'evening'>('morning');

  // Sample real data for 4 pill compartments
  const [pillSchedule, setPillSchedule] = useState<Record<string, PillItem[]>>({
    morning: [
      { id: 'p1', name: 'Amlodipine', dosage: '5mg - 1 viên', instruction: 'Sau khi ăn sáng 30p', type: 'tablet', taken: true },
      { id: 'p2', name: 'Metformin', dosage: '500mg - 1 viên', instruction: 'Trong bữa ăn', type: 'capsule', taken: true },
    ],
    noon: [
      { id: 'p3', name: 'Vitamin C & Kẽm', dosage: '1 viên sủi', instruction: 'Sau khi ăn trưa', type: 'tablet', taken: false },
    ],
    afternoon: [
      { id: 'p4', name: 'Siro Ho Bổ Phế', dosage: '10ml', instruction: 'Uống trước 17:00', type: 'syrup', taken: false },
    ],
    evening: [
      { id: 'p5', name: 'Atorvastatin', dosage: '10mg - 1 viên', instruction: 'Uống trước khi đi ngủ', type: 'tablet', taken: false },
      { id: 'p6', name: 'Omega-3 Dầu Cá', dosage: '1000mg - 1 viên', instruction: 'Sau khi ăn tối', type: 'capsule', taken: false },
    ],
  });

  const togglePillTaken = (slot: string, pillId: string) => {
    setPillSchedule((prev) => ({
      ...prev,
      [slot]: prev[slot].map((p) => (p.id === pillId ? { ...p, taken: !p.taken } : p)),
    }));
  };

  const currentPills = pillSchedule[activeSlot] || [];
  const takenCount = currentPills.filter((p) => p.taken).length;
  const totalCount = currentPills.length;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.badgeText}>HỘP THUỐC ĐIỆN TỬ 4.0</Text>
          <Text style={[styles.title, { fontSize: scaleFont(16) }]}>Hộp Thuốc 4 Buổi • {memberName}</Text>
        </View>
        <TouchableOpacity onPress={onNavigateToReminders}>
          <Text style={styles.seeAllText}>Xem tất cả ›</Text>
        </TouchableOpacity>
      </View>

      {/* 4 Slots Selector */}
      <View style={styles.slotsRow}>
        <TouchableOpacity
          style={[styles.slotTab, activeSlot === 'morning' && styles.slotTabActiveMorning]}
          onPress={() => setActiveSlot('morning')}
        >
          <Text style={styles.slotIcon}>🌅</Text>
          <Text style={[styles.slotLabel, activeSlot === 'morning' && styles.slotLabelActive]}>Sáng</Text>
          <Text style={styles.slotTime}>07:00</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.slotTab, activeSlot === 'noon' && styles.slotTabActiveNoon]}
          onPress={() => setActiveSlot('noon')}
        >
          <Text style={styles.slotIcon}>☀️</Text>
          <Text style={[styles.slotLabel, activeSlot === 'noon' && styles.slotLabelActive]}>Trưa</Text>
          <Text style={styles.slotTime}>12:00</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.slotTab, activeSlot === 'afternoon' && styles.slotTabActiveAfternoon]}
          onPress={() => setActiveSlot('afternoon')}
        >
          <Text style={styles.slotIcon}>🌆</Text>
          <Text style={[styles.slotLabel, activeSlot === 'afternoon' && styles.slotLabelActive]}>Chiều</Text>
          <Text style={styles.slotTime}>17:30</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.slotTab, activeSlot === 'evening' && styles.slotTabActiveEvening]}
          onPress={() => setActiveSlot('evening')}
        >
          <Text style={styles.slotIcon}>🌙</Text>
          <Text style={[styles.slotLabel, activeSlot === 'evening' && styles.slotLabelActive]}>Tối</Text>
          <Text style={styles.slotTime}>20:30</Text>
        </TouchableOpacity>
      </View>

      {/* Slot Progress Summary */}
      <View style={styles.progressRow}>
        <Text style={styles.progressText}>
          Tiến độ cữ này: <Text style={styles.progressBold}>{takenCount}/{totalCount} thuốc đã uống</Text>
        </Text>
        {takenCount === totalCount && totalCount > 0 && (
          <View style={styles.doneBadge}>
            <Text style={styles.doneBadgeText}>✓ Hoàn thành</Text>
          </View>
        )}
      </View>

      {/* Pill Items List */}
      <View style={styles.pillList}>
        {currentPills.map((pill) => (
          <View key={pill.id} style={[styles.pillCard, pill.taken && styles.pillCardTaken]}>
            <View style={styles.pillIconCol}>
              <Text style={styles.pillEmoji}>
                {pill.type === 'capsule' ? '💊' : pill.type === 'syrup' ? '💧' : '⚪'}
              </Text>
            </View>

            <View style={styles.pillInfoCol}>
              <Text style={[styles.pillName, pill.taken && styles.pillNameTaken]}>{pill.name}</Text>
              <Text style={styles.pillDosage}>{pill.dosage}</Text>
              <Text style={styles.pillInstruction}>🥄 {pill.instruction}</Text>
            </View>

            <TouchableOpacity
              style={[styles.checkBtn, pill.taken && styles.checkBtnTaken]}
              onPress={() => togglePillTaken(activeSlot, pill.id)}
              activeOpacity={0.8}
            >
              <Text style={[styles.checkBtnText, pill.taken && styles.checkBtnTextTaken]}>
                {pill.taken ? '✓ Đã uống' : 'Uống ngay'}
              </Text>
            </TouchableOpacity>
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginVertical: spacing.xs + 2,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...shadows.soft,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#0D9488',
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  title: {
    ...typography.h3,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  seeAllText: {
    fontSize: 12,
    color: colors.primary,
    fontWeight: '700',
  },
  slotsRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  slotTab: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: borderRadius.md,
    paddingVertical: spacing.xs + 2,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  slotTabActiveMorning: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
  },
  slotTabActiveNoon: {
    backgroundColor: '#EFF6FF',
    borderColor: '#3B82F6',
  },
  slotTabActiveAfternoon: {
    backgroundColor: '#FFEDD5',
    borderColor: '#F97316',
  },
  slotTabActiveEvening: {
    backgroundColor: '#F3E8FF',
    borderColor: '#9333EA',
  },
  slotIcon: {
    fontSize: 16,
    marginBottom: 2,
  },
  slotLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  slotLabelActive: {
    color: '#0F172A',
  },
  slotTime: {
    fontSize: 9,
    color: '#94A3B8',
    marginTop: 1,
  },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs + 2,
  },
  progressText: {
    fontSize: 11.5,
    color: '#64748B',
  },
  progressBold: {
    fontWeight: '700',
    color: '#1E293B',
  },
  doneBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  doneBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#15803D',
  },
  pillList: {
    gap: spacing.xs + 2,
  },
  pillCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: borderRadius.md,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  pillCardTaken: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
    opacity: 0.85,
  },
  pillIconCol: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  pillEmoji: {
    fontSize: 18,
  },
  pillInfoCol: {
    flex: 1,
  },
  pillName: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  pillNameTaken: {
    textDecorationLine: 'line-through',
    color: '#64748B',
  },
  pillDosage: {
    fontSize: 11,
    color: '#475569',
    marginTop: 1,
  },
  pillInstruction: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 2,
  },
  checkBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
    borderRadius: borderRadius.full,
  },
  checkBtnTaken: {
    backgroundColor: '#10B981',
  },
  checkBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textInverted,
  },
  checkBtnTextTaken: {
    color: '#FFFFFF',
  },
});
