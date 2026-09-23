import React from 'react';
import { View, Text, StyleSheet, ViewStyle, TouchableOpacity } from 'react-native';
import { WarningBadge } from './WarningBadge';
import { WarningLevel } from '../../types';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import { useSeniorMode } from '../../context/SeniorModeContext';

interface HealthCardProps {
  title: string;
  value: string | number;
  unit: string;
  measuredAt?: string;
  warningLevel?: WarningLevel;
  icon?: React.ReactNode;
  onPress?: () => void;
  onMenuPress?: () => void;
  subtitle?: string;
  style?: ViewStyle;
}

const formatTimeMinute = (timeStr?: string) => {
  if (!timeStr) return '';
  const d = new Date(timeStr);
  if (isNaN(d.getTime())) return timeStr;
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const HealthCard: React.FC<HealthCardProps> = ({
  title,
  value,
  unit,
  measuredAt,
  warningLevel = 'normal',
  icon,
  onPress,
  onMenuPress,
  subtitle,
  style,
}) => {
  const { scaleFont } = useSeniorMode();

  const getBorderColor = () => {
    switch (warningLevel) {
      case 'danger':
        return colors.statusDanger;
      case 'warning':
        return colors.statusWarning;
      case 'normal':
      default:
        return colors.border;
    }
  };

  const formattedTime = formatTimeMinute(measuredAt);

  const Content = (
    <View
      style={[
        styles.cardContainer,
        { borderColor: getBorderColor(), borderWidth: warningLevel !== 'normal' ? 1.5 : 1 },
        shadows.soft,
        style,
      ]}
    >
      <View style={styles.headerRow}>
        <View style={styles.titleContainer}>
          {icon ? <View style={styles.iconContainer}>{icon}</View> : null}
          <Text style={[styles.title, { fontSize: scaleFont(14) }]}>{title}</Text>
          {formattedTime ? <Text style={[styles.headerTime, { fontSize: scaleFont(12) }]}> ({formattedTime})</Text> : null}
        </View>

        <View style={styles.headerRightRow}>
          <WarningBadge level={warningLevel} size="sm" />
          {onMenuPress ? (
            <TouchableOpacity
              style={styles.menuBtn}
              onPress={(e) => {
                e.stopPropagation();
                onMenuPress();
              }}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={styles.menuIcon}>⋮</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <View style={styles.valueRow}>
        <Text style={[styles.displayValue, { fontSize: scaleFont(32) }]}>{value}</Text>
        <Text style={[styles.unitText, { fontSize: scaleFont(14) }]}>{unit}</Text>
      </View>

      {subtitle ? <Text style={[styles.subtitle, { fontSize: scaleFont(12) }]}>{subtitle}</Text> : null}
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity activeOpacity={0.85} onPress={onPress}>
        {Content}
      </TouchableOpacity>
    );
  }

  return Content;
};

const styles = StyleSheet.create({
  cardContainer: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: spacing.xs,
  },
  iconContainer: {
    marginRight: spacing.xs,
  },
  title: {
    ...typography.bodyBold,
    color: colors.textSecondary,
  },
  headerTime: {
    ...typography.caption,
    color: colors.textMuted,
    fontSize: 12,
  },
  headerRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  menuBtn: {
    marginLeft: spacing.xs,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  menuIcon: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginVertical: spacing.xs,
  },
  displayValue: {
    ...typography.display,
    color: colors.textPrimary,
  },
  unitText: {
    ...typography.bodyBold,
    color: colors.textSecondary,
    marginLeft: spacing.xs,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
});
