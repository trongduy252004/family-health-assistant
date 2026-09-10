import React from 'react';
import { View, Text, StyleSheet, ViewStyle, TouchableOpacity } from 'react-native';
import { WarningBadge } from './WarningBadge';
import { WarningLevel } from '../../types';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';

interface HealthCardProps {
  title: string;
  value: string | number;
  unit: string;
  measuredAt?: string;
  warningLevel?: WarningLevel;
  icon?: React.ReactNode;
  onPress?: () => void;
  subtitle?: string;
  style?: ViewStyle;
}

export const HealthCard: React.FC<HealthCardProps> = ({
  title,
  value,
  unit,
  measuredAt,
  warningLevel = 'normal',
  icon,
  onPress,
  subtitle,
  style,
}) => {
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
          <Text style={styles.title}>{title}</Text>
        </View>
        <WarningBadge level={warningLevel} size="sm" />
      </View>

      <View style={styles.valueRow}>
        <Text style={styles.displayValue}>{value}</Text>
        <Text style={styles.unitText}>{unit}</Text>
      </View>

      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}

      {measuredAt ? (
        <Text style={styles.timeText}>Đo lúc: {measuredAt}</Text>
      ) : null}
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
  },
  iconContainer: {
    marginRight: spacing.xs,
  },
  title: {
    ...typography.bodyBold,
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
  timeText: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
});
