import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ViewStyle } from 'react-native';
import { NotificationBellButton } from './NotificationBellButton';
import { useFamily } from '../../context/FamilyContext';
import { useSeniorMode } from '../../context/SeniorModeContext';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';

interface HeaderProps {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  onBackPress?: () => void;
  showMemberSelector?: boolean;
  onMemberSelectorPress?: () => void;
  rightAction?: React.ReactNode;
  style?: ViewStyle;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  subtitle,
  showBack = false,
  onBackPress,
  showMemberSelector = true,
  onMemberSelectorPress,
  rightAction,
  style,
}) => {
  const { activeMember } = useFamily();
  const { scaleFont } = useSeniorMode();

  return (
    <View style={[styles.container, shadows.soft, style]}>
      <View style={styles.topRow}>
        {showBack ? (
          <TouchableOpacity style={styles.backButton} onPress={onBackPress}>
            <Text style={[styles.backText, { fontSize: scaleFont(28) }]}>‹</Text>
          </TouchableOpacity>
        ) : null}

        <View style={styles.titleContainer}>
          <Text style={[styles.title, { fontSize: scaleFont(20) }]} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? <Text style={[styles.subtitle, { fontSize: scaleFont(12) }]}>{subtitle}</Text> : null}
        </View>

        <View style={styles.rightControlsRow}>
          {rightAction ? <View style={styles.rightContainer}>{rightAction}</View> : null}
          <NotificationBellButton />
        </View>
      </View>

      {showMemberSelector ? (
        <View style={styles.memberRow}>
          <TouchableOpacity
            style={styles.memberPill}
            onPress={onMemberSelectorPress}
            activeOpacity={0.7}
          >
            <View style={styles.avatarCircle}>
              <Text style={[styles.avatarText, { fontSize: scaleFont(12) }]}>
                {activeMember?.displayName ? activeMember.displayName.charAt(0).toUpperCase() : 'G'}
              </Text>
            </View>
            <View style={styles.memberInfo}>
              <Text style={[styles.memberLabel, { fontSize: scaleFont(12) }]}>Đang xem hồ sơ:</Text>
              <Text style={[styles.memberName, { fontSize: scaleFont(13) }]} numberOfLines={1}>
                {activeMember ? `${activeMember.displayName} (${activeMember.relationship || 'Thành viên'})` : 'Chọn thành viên'}
              </Text>
            </View>
            <Text style={[styles.chevronText, { fontSize: scaleFont(14) }]}>▾</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    paddingTop: spacing.md + 8,
    paddingBottom: spacing.sm + 4,
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 36,
  },
  backButton: {
    paddingRight: spacing.sm,
    paddingVertical: spacing.xs,
  },
  backText: {
    fontSize: 28,
    lineHeight: 28,
    color: colors.primary,
    fontWeight: '300',
  },
  titleContainer: {
    flex: 1,
  },
  title: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  rightControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: spacing.xs,
  },
  rightContainer: {
    marginLeft: spacing.xs,
  },
  memberRow: {
    marginTop: spacing.sm,
  },
  memberPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: colors.primary + '30',
  },
  avatarCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.xs + 2,
  },
  avatarText: {
    color: colors.textInverted,
    fontSize: 12,
    fontWeight: '700',
  },
  memberInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  memberLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginRight: spacing.xs,
  },
  memberName: {
    ...typography.bodyBold,
    color: colors.primaryDark,
    fontSize: 13,
  },
  chevronText: {
    fontSize: 14,
    color: colors.primary,
    marginLeft: spacing.xs,
  },
});
