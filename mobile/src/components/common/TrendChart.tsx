import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { colors, typography, spacing, borderRadius } from '../../theme';

export type TimeRange = '7d' | '1m' | '1y' | '3y' | 'all';

export interface ChartDataPoint {
  label: string;
  value: number;
  secondaryValue?: number;
  dateStr?: string;
  warningLevel?: string;
}

export type DataPoint = ChartDataPoint;

interface TrendChartProps {
  title: string;
  unit: string;
  data: ChartDataPoint[];
  primaryColor?: string;
  secondaryColor?: string;
  type?: 'line' | 'bar';
  onRangeChange?: (range: TimeRange) => void;
  headerRight?: React.ReactNode;
}

export const TrendChart: React.FC<TrendChartProps> = ({
  title,
  unit,
  data,
  primaryColor = colors.primary,
  secondaryColor = colors.statusDanger,
  onRangeChange,
  headerRight,
}) => {
  const [selectedRange, setSelectedRange] = useState<TimeRange>('7d');

  const handleRangeSelect = (range: TimeRange) => {
    setSelectedRange(range);
    if (onRangeChange) onRangeChange(range);
  };

  const maxValue = Math.max(...data.map((d) => Math.max(d.value, d.secondaryValue || 0)), 1);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text style={styles.title}>{title}</Text>
          {headerRight}
        </View>

        {/* Mốc Thời gian: 7 ngày, 1 tháng, 1 năm, 3 năm, Tất cả */}
        <View style={styles.rangeSelector}>
          {(['7d', '1m', '1y', '3y', 'all'] as TimeRange[]).map((range) => {
            const isActive = selectedRange === range;
            const labels: Record<TimeRange, string> = {
              '7d': '7 ngày',
              '1m': '1 tháng',
              '1y': '1 năm',
              '3y': '3 năm',
              'all': 'Tất cả',
            };
            return (
              <TouchableOpacity
                key={range}
                style={[styles.rangePill, isActive && { backgroundColor: primaryColor }]}
                onPress={() => handleRangeSelect(range)}
              >
                <Text style={[styles.rangeText, isActive && styles.rangeTextActive]}>{labels[range]}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Vùng Vẽ Biểu đồ Trực quan */}
      {data.length === 0 ? (
        <View style={styles.emptyChart}>
          <Text style={styles.emptyText}>Chưa đủ dữ liệu biểu diễn xu hướng</Text>
        </View>
      ) : (
        <View style={styles.chartBody}>
          <View style={styles.barsRow}>
            {data.map((item, idx) => {
              const mainHeight = Math.max(15, (item.value / maxValue) * 100);
              const secHeight = item.secondaryValue ? Math.max(15, (item.secondaryValue / maxValue) * 100) : 0;

              return (
                <View key={idx} style={styles.barColumn}>
                  <View style={styles.barsPairContainer}>
                    {item.secondaryValue !== undefined && (
                      <View style={[styles.bar, { height: `${secHeight}%`, backgroundColor: secondaryColor }]} />
                    )}
                    <View style={[styles.bar, { height: `${mainHeight}%`, backgroundColor: primaryColor }]} />
                  </View>
                  <Text style={styles.barLabel} numberOfLines={1}>
                    {item.label}
                  </Text>
                  <Text style={styles.barValueText}>{item.value}</Text>
                </View>
              );
            })}
          </View>

          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: primaryColor }]} />
              <Text style={styles.legendText}>Chỉ số chính ({unit})</Text>
            </View>
            {data.some((d) => d.secondaryValue !== undefined) && (
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: secondaryColor }]} />
                <Text style={styles.legendText}>Tâm trương (mmHg)</Text>
              </View>
            )}
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  header: {
    marginBottom: spacing.md,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  title: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  rangeSelector: {
    flexDirection: 'row',
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    padding: 3,
    alignSelf: 'flex-start',
  },
  rangePill: {
    paddingHorizontal: spacing.xs + 4,
    paddingVertical: 4,
    borderRadius: borderRadius.sm,
    marginRight: 2,
  },
  rangeText: {
    ...typography.caption,
    fontSize: 11,
    color: colors.textSecondary,
  },
  rangeTextActive: {
    color: colors.textInverted,
    fontWeight: '700',
  },
  emptyChart: {
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    ...typography.caption,
    color: colors.textMuted,
  },
  chartBody: {
    marginTop: spacing.xs,
  },
  barsRow: {
    flexDirection: 'row',
    height: 140,
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: 4,
  },
  barColumn: {
    alignItems: 'center',
    flex: 1,
    height: '100%',
    justifyContent: 'flex-end',
  },
  barsPairContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: '75%',
  },
  bar: {
    width: 12,
    borderRadius: 4,
    marginHorizontal: 2,
  },
  barLabel: {
    ...typography.caption,
    fontSize: 10,
    color: colors.textSecondary,
    marginTop: 4,
  },
  barValueText: {
    ...typography.caption,
    fontSize: 9,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  legendRow: {
    flexDirection: 'row',
    marginTop: spacing.sm,
    justifyContent: 'center',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: spacing.sm,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 4,
  },
  legendText: {
    ...typography.caption,
    fontSize: 11,
    color: colors.textSecondary,
  },
});
