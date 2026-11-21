import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import { useSeniorMode } from '../../context/SeniorModeContext';
import { useFamily } from '../../context/FamilyContext';
import { remindersService } from '../../api/reminders.service';
import { treatmentService } from '../../api/treatment.service';

import { AppIcon } from './AppIcon';
export interface PillItem {
  id: string;
  name: string;
  dosage: string;
  instruction: string;
  type: 'capsule' | 'tablet' | 'syrup';
  taken: boolean;
  reminderId?: string;
  roadmapId?: string;
  medicationId?: string;
  scheduledTimeStr?: string;
}

interface VisualPillBoxProps {
  memberName?: string;
  onNavigateToReminders?: () => void;
}

const DEFAULT_SCHEDULE: Record<string, PillItem[]> = {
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
};

export const VisualPillBoxWidget: React.FC<VisualPillBoxProps> = ({
  memberName = 'Gia đình',
  onNavigateToReminders,
}) => {
  const { scaleFont } = useSeniorMode();
  const { activeMember } = useFamily();
  const [activeSlot, setActiveSlot] = useState<'morning' | 'noon' | 'afternoon' | 'evening'>('morning');
  const [pillSchedule, setPillSchedule] = useState<Record<string, PillItem[]>>(DEFAULT_SCHEDULE);

  const loadMemberPills = useCallback(async () => {
    if (!activeMember?.memberId) return;
    try {
      const [reminders, roadmaps] = await Promise.all([
        remindersService.getMemberReminders(activeMember.memberId).catch(() => []),
        treatmentService.getMemberRoadmaps(activeMember.memberId).catch(() => []),
      ]);

      const built: Record<string, PillItem[]> = {
        morning: [],
        noon: [],
        afternoon: [],
        evening: [],
      };

      const todayStr = new Date().toISOString().split('T')[0];

      // 1. Lấy từ lộ trình điều trị 4 buổi (treatment_roadmaps)
      for (const rm of roadmaps || []) {
        if (rm.status && rm.status !== 'active') continue;
        const meds = rm.medications || [];
        const todayLogs = (rm as any).todayLogs || [];
        for (const m of meds) {
          let timingObj: any = m.timing;
          if (typeof timingObj === 'string') {
            try {
              timingObj = JSON.parse(timingObj);
            } catch {
              timingObj = {};
            }
          }
          const instrLabel =
            m.instructions === 'before_meal'
              ? 'Uống trước bữa ăn 30 phút'
              : m.instructions === 'with_meal'
              ? 'Uống trong bữa ăn'
              : 'Uống sau bữa ăn';
          (['morning', 'noon', 'afternoon', 'evening'] as const).forEach((slotKey) => {
            if (timingObj?.[slotKey]) {
              const isTaken = todayLogs.some(
                (l: any) =>
                  l.time_slot === slotKey &&
                  l.status === 'taken' &&
                  (!l.medication_id || l.medication_id === m.id)
              );
              built[slotKey].push({
                id: `rm-${rm.id}-${m.id}-${slotKey}`,
                name: m.name,
                dosage: m.dosage || '1 liều',
                instruction: instrLabel,
                type: /siro|xịt|dung dịch|gói/i.test(`${m.name} ${m.dosage}`) ? 'syrup' : 'tablet',
                taken: isTaken,
                roadmapId: rm.id,
                medicationId: m.id,
              });
            }
          });
        }
      }

      // 2. Lấy từ lịch nhắc uống thuốc (reminders)
      for (const r of reminders || []) {
        if (r.reminder_type !== 'medication' || r.is_active === false) continue;
        const times = Array.isArray(r.reminder_times) && r.reminder_times.length > 0 ? r.reminder_times : ['08:00'];
        const logs = Array.isArray((r as any).recent_logs) ? (r as any).recent_logs : [];
        const takenToday = logs.some(
          (l: any) => l.status === 'completed' && String(l.scheduled_time || '').startsWith(todayStr)
        );
        for (const t of times) {
          const hour = parseInt(String(t).slice(0, 2), 10) || 8;
          const slotKey =
            hour < 11 ? 'morning' : hour < 14 ? 'noon' : hour < 18 ? 'afternoon' : 'evening';
          const cleanName = r.title.replace(/^(Nhắc uống thuốc:|Uống thuốc|Uống)\s*/i, '').trim() || r.title;
          if (!built[slotKey].some((existing) => existing.name.toLowerCase() === cleanName.toLowerCase())) {
            built[slotKey].push({
              id: `rem-${r.id}-${t}`,
              name: cleanName,
              dosage: `Lúc ${String(t).slice(0, 5)}`,
              instruction: (r.notes || 'Uống đúng giờ theo chỉ định').replace(/\[.*?\]/g, '').trim(),
              type: /siro|xịt|nhỏ|gói/i.test(cleanName) ? 'syrup' : 'capsule',
              taken: takenToday,
              reminderId: r.id,
              scheduledTimeStr: String(t).slice(0, 5),
            });
          }
        }
      }

      const totalFound =
        built.morning.length + built.noon.length + built.afternoon.length + built.evening.length;
      if (totalFound > 0) {
        setPillSchedule(built);
      } else {
        setPillSchedule(DEFAULT_SCHEDULE);
      }
    } catch {
      setPillSchedule(DEFAULT_SCHEDULE);
    }
  }, [activeMember?.memberId]);

  useEffect(() => {
    loadMemberPills();
  }, [loadMemberPills]);

  const togglePillTaken = async (slot: string, pillId: string) => {
    const targetPill = (pillSchedule[slot] || []).find((p) => p.id === pillId);
    const nextTaken = targetPill ? !targetPill.taken : true;

    setPillSchedule((prev) => ({
      ...prev,
      [slot]: prev[slot].map((p) => (p.id === pillId ? { ...p, taken: nextTaken } : p)),
    }));

    if (!targetPill) return;
    const todayStr = new Date().toISOString().split('T')[0];

    try {
      if (targetPill.roadmapId) {
        await treatmentService.logDose({
          roadmapId: targetPill.roadmapId,
          medicationId: targetPill.medicationId,
          logDate: todayStr,
          timeSlot: slot,
          status: nextTaken ? 'taken' : 'skipped',
        });
      } else if (targetPill.reminderId) {
        await remindersService.logReminderAction(
          targetPill.reminderId,
          new Date().toISOString(),
          nextTaken ? 'completed' : 'skipped'
        );
      }
    } catch (e) {
      console.warn('Lỗi đồng bộ điểm danh hộp thuốc:', e);
    }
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
          <AppIcon name="weather-sunset-up" style={styles.slotIcon} standalone />
          <Text style={[styles.slotLabel, activeSlot === 'morning' && styles.slotLabelActive]}>Sáng</Text>
          <Text style={styles.slotTime}>07:00</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.slotTab, activeSlot === 'noon' && styles.slotTabActiveNoon]}
          onPress={() => setActiveSlot('noon')}
        >
          <AppIcon name="white-balance-sunny" style={styles.slotIcon} standalone />
          <Text style={[styles.slotLabel, activeSlot === 'noon' && styles.slotLabelActive]}>Trưa</Text>
          <Text style={styles.slotTime}>12:00</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.slotTab, activeSlot === 'afternoon' && styles.slotTabActiveAfternoon]}
          onPress={() => setActiveSlot('afternoon')}
        >
          <AppIcon name="weather-sunset-down" style={styles.slotIcon} standalone />
          <Text style={[styles.slotLabel, activeSlot === 'afternoon' && styles.slotLabelActive]}>Chiều</Text>
          <Text style={styles.slotTime}>17:30</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.slotTab, activeSlot === 'evening' && styles.slotTabActiveEvening]}
          onPress={() => setActiveSlot('evening')}
        >
          <AppIcon name="weather-night" style={styles.slotIcon} standalone />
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
            <Text style={styles.doneBadgeText}><AppIcon name="check" /> Hoàn thành</Text>
          </View>
        )}
      </View>

      {/* Pill Items List */}
      <View style={styles.pillList}>
        {currentPills.map((pill) => (
          <View key={pill.id} style={[styles.pillCard, pill.taken && styles.pillCardTaken]}>
            <View style={styles.pillIconCol}>
              <Text style={styles.pillEmoji}>
                {pill.type === 'capsule' ? <AppIcon name="pill" /> : pill.type === 'syrup' ? <AppIcon name="water-outline" /> : <AppIcon name="circle-outline" />}
              </Text>
            </View>

            <View style={styles.pillInfoCol}>
              <Text style={[styles.pillName, pill.taken && styles.pillNameTaken]}>{pill.name}</Text>
              <Text style={styles.pillDosage}>{pill.dosage}</Text>
              <Text style={styles.pillInstruction}><AppIcon name="silverware-spoon" /> {pill.instruction}</Text>
            </View>

            <TouchableOpacity
              style={[styles.checkBtn, pill.taken && styles.checkBtnTaken]}
              onPress={() => togglePillTaken(activeSlot, pill.id)}
              activeOpacity={0.8}
            >
              <Text style={[styles.checkBtnText, pill.taken && styles.checkBtnTextTaken]}>
                {pill.taken ? <><AppIcon name="check" />{" Đã uống"}</> : 'Uống ngay'}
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
