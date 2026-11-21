import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import { useSeniorMode } from '../../context/SeniorModeContext';

import { AppIcon } from './AppIcon';
interface SmartDynamicGreetingProps {
  userName?: string;
  activeMemberName?: string;
  onOpenVoiceAI?: () => void;
  onOpenQuickVitals?: () => void;
  onOpenSOS?: () => void;
  onOpenMedicalID?: () => void;
}

export const SmartDynamicGreetingCard: React.FC<SmartDynamicGreetingProps> = ({
  userName = 'Bạn',
  activeMemberName,
  onOpenVoiceAI,
  onOpenQuickVitals,
  onOpenSOS,
  onOpenMedicalID,
}) => {
  const { scaleFont } = useSeniorMode();

  const timeGreeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 11) {
      return {
        greeting: 'Chào buổi sáng',
        icon: '🌅',
        tip: 'Khởi đầu ngày mới với một ly nước ấm và đo huyết áp sau khi thức dậy 30 phút.',
        gradientBg: '#EFF6FF',
        badgeColor: '#3B82F6',
      };
    } else if (hour >= 11 && hour < 14) {
      return {
        greeting: 'Chào buổi trưa',
        icon: '☀️',
        tip: 'Đừng quên kiểm tra đơn thuốc sau bữa trưa và dành 15-20 phút nghỉ ngơi thư giãn.',
        gradientBg: '#FEF3C7',
        badgeColor: '#D97706',
      };
    } else if (hour >= 14 && hour < 18) {
      return {
        greeting: 'Chào buổi chiều',
        icon: '🌆',
        tip: 'Vận động nhẹ nhàng và bổ sung đủ nước để duy trì huyết áp và chuyển hóa ổn định.',
        gradientBg: '#F0FDF4',
        badgeColor: '#10B981',
      };
    } else {
      return {
        greeting: 'Chào buổi tối',
        icon: '🌙',
        tip: 'Uống thuốc đúng giờ, hạn chế ăn mặn trước khi ngủ để có một giấc ngủ sâu ngon giấc.',
        gradientBg: '#F5F3FF',
        badgeColor: '#8B5CF6',
      };
    }
  }, []);

  return (
    <View style={[styles.card, { backgroundColor: timeGreeting.gradientBg }]}>
      <View style={styles.topRow}>
        <View style={styles.textColumn}>
          <View style={styles.badgeRow}>
            <AppIcon name={timeGreeting.icon} style={styles.icon} standalone />
            <Text style={[styles.badgeText, { color: timeGreeting.badgeColor }]}>{timeGreeting.greeting}</Text>
          </View>
          <Text style={[styles.nameText, { fontSize: scaleFont(18) }]} numberOfLines={1}>
            {userName} <AppIcon name="hand-wave-outline" />
          </Text>
        </View>

        {/* SOS Rapid Medical Emergency Button */}
        <TouchableOpacity style={styles.sosQuickBtn} onPress={onOpenSOS} activeOpacity={0.85}>
          <Text style={styles.sosText}>SOS 115</Text>
        </TouchableOpacity>
      </View>

      <Text style={[styles.tipText, { fontSize: scaleFont(12) }]}>
        {timeGreeting.tip}
      </Text>

      {/* Quick 1-tap Actions Bar */}
      <View style={styles.actionsBar}>
        <TouchableOpacity style={styles.actionChip} onPress={onOpenVoiceAI} activeOpacity={0.8}>
          <AppIcon name="microphone-outline" style={styles.actionIcon} standalone />
          <Text style={styles.actionText}>Nói với AI</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionChip} onPress={onOpenQuickVitals} activeOpacity={0.8}>
          <AppIcon name="water-outline" style={styles.actionIcon} standalone />
          <Text style={styles.actionText}>Đo sinh hiệu</Text>
        </TouchableOpacity>

        {onOpenMedicalID && (
          <TouchableOpacity style={styles.actionChip} onPress={onOpenMedicalID} activeOpacity={0.8}>
            <AppIcon name="clipboard-text-outline" style={styles.actionIcon} standalone />
            <Text style={styles.actionText}>Thẻ Y Tế</Text>
          </TouchableOpacity>
        )}

        {activeMemberName && (
          <View style={styles.memberTag}>
            <Text style={styles.memberTagText} numberOfLines={1}>
              <AppIcon name="account-outline" /> {activeMemberName}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginVertical: spacing.xs,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...shadows.soft,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.xs,
  },
  textColumn: {
    flex: 1,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  icon: {
    fontSize: 14,
    marginRight: 4,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  nameText: {
    ...typography.h3,
    color: colors.textPrimary,
    fontWeight: '800',
  },
  sosQuickBtn: {
    backgroundColor: '#DC2626',
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
    borderRadius: borderRadius.full,
    ...shadows.soft,
  },
  sosText: {
    color: colors.textInverted,
    fontWeight: '800',
    fontSize: 11,
    letterSpacing: 0.5,
  },
  tipText: {
    color: '#475569',
    lineHeight: 18,
    marginBottom: spacing.sm,
  },
  actionsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 1,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    ...shadows.soft,
  },
  actionIcon: {
    fontSize: 13,
    marginRight: 4,
  },
  actionText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  memberTag: {
    flex: 1,
    alignItems: 'flex-end',
  },
  memberTagText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
});
