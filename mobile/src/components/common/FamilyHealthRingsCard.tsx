import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import { useSeniorMode } from '../../context/SeniorModeContext';

import { AppIcon } from './AppIcon';
interface FamilyHealthRingsProps {
  vitalsScore?: number;      // 0 - 100
  adherenceScore?: number;   // 0 - 100
  vaccineScore?: number;     // 0 - 100
  overallScore?: number;     // 0 - 100
  grade?: string;            // 'Xuất sắc' | 'Tốt' | 'Cần chú ý' | 'Nguy cơ'
  onPressDetails?: () => void;
}

export const FamilyHealthRingsCard: React.FC<FamilyHealthRingsProps> = ({
  vitalsScore = 85,
  adherenceScore = 90,
  vaccineScore = 80,
  overallScore = 86,
  grade = 'Tốt',
  onPressDetails,
}) => {
  const { scaleFont } = useSeniorMode();

  const gradeColor = useMemo(() => {
    if (overallScore >= 85) return '#10B981'; // Xanh ngọc
    if (overallScore >= 70) return '#3B82F6'; // Xanh dương
    if (overallScore >= 50) return '#F59E0B'; // Vàng cam
    return '#EF4444';                         // Đỏ
  }, [overallScore]);

  const outerBorderColors = useMemo(() => {
    if (vitalsScore >= 90) return { borderColor: '#F43F5E' };
    if (vitalsScore >= 60) return { borderColor: '#FEE2E2', borderTopColor: '#F43F5E', borderRightColor: '#F43F5E', borderBottomColor: '#F43F5E' };
    if (vitalsScore > 0) return { borderColor: '#FEE2E2', borderTopColor: '#F43F5E', borderRightColor: '#F43F5E' };
    return { borderColor: '#FEE2E2' };
  }, [vitalsScore]);

  const middleBorderColors = useMemo(() => {
    if (adherenceScore >= 95) return { borderColor: '#10B981' };
    if (adherenceScore >= 70) {
      return {
        borderColor: '#D1FAE5',
        borderTopColor: '#10B981',
        borderRightColor: '#10B981',
        borderBottomColor: '#10B981',
      };
    }
    if (adherenceScore >= 40) {
      return {
        borderColor: '#D1FAE5',
        borderTopColor: '#10B981',
        borderRightColor: '#10B981',
      };
    }
    if (adherenceScore > 0) {
      return {
        borderColor: '#D1FAE5',
        borderTopColor: '#10B981',
      };
    }
    return {
      borderColor: '#D1FAE5',
      borderTopColor: '#D1FAE5',
      borderRightColor: '#D1FAE5',
      borderBottomColor: '#D1FAE5',
    };
  }, [adherenceScore]);

  const innerBorderColors = useMemo(() => {
    if (vaccineScore >= 90) return { borderColor: '#6366F1' };
    if (vaccineScore >= 60) return { borderColor: '#E0E7FF', borderTopColor: '#6366F1', borderLeftColor: '#6366F1', borderRightColor: '#6366F1' };
    if (vaccineScore > 0) return { borderColor: '#E0E7FF', borderTopColor: '#6366F1', borderLeftColor: '#6366F1' };
    return { borderColor: '#E0E7FF' };
  }, [vaccineScore]);

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.9}
      onPress={onPressDetails}
    >
      <View style={styles.headerRow}>
        <View style={styles.titleWrap}>
          <Text style={styles.badgeText}>APPLE HEALTH VITALITY RINGS</Text>
          <Text style={[styles.title, { fontSize: scaleFont(16) }]}>Bộ 3 Vòng Sức Khỏe Gia Đình</Text>
        </View>
        <View style={[styles.gradeBadge, { backgroundColor: gradeColor + '20', borderColor: gradeColor }]}>
          <Text style={[styles.gradeText, { color: gradeColor }]}>{grade}</Text>
        </View>
      </View>

      <View style={styles.contentRow}>
        {/* Ring Center Gauge */}
        <View style={styles.ringsVisualContainer}>
          {/* Vòng ngoài: Sinh hiệu (Đỏ San hô #F43F5E) */}
          <View style={[styles.ringTrack, styles.ringOuter, outerBorderColors]}>
            {/* Vòng giữa: Tuân thủ uống thuốc (Xanh ngọc #10B981) */}
            <View style={[styles.ringTrack, styles.ringMiddle, middleBorderColors]}>
              {/* Vòng trong: Tiêm chủng & Y tế (Xanh tím #6366F1) */}
              <View style={[styles.ringTrack, styles.ringInner, innerBorderColors]}>
                <View style={styles.ringCenter}>
                  <Text style={[styles.scoreNumber, { color: gradeColor }]}>{overallScore}</Text>
                  <Text style={styles.scoreUnit}>/100</Text>
                  <Text style={styles.scoreSub}>Điểm 4.0</Text>
                </View>
              </View>
            </View>
          </View>
        </View>

        {/* Breakdown Metric Bars */}
        <View style={styles.metricsColumn}>
          {/* 1. Sinh hiệu */}
          <View style={styles.metricItem}>
            <View style={styles.metricHeader}>
              <View style={styles.metricLabelRow}>
                <View style={[styles.dot, { backgroundColor: '#F43F5E' }]} />
                <Text style={styles.metricLabel}>Độ ổn định Sinh hiệu</Text>
              </View>
              <Text style={[styles.metricValue, { color: '#F43F5E' }]}>{vitalsScore}%</Text>
            </View>
            <View style={styles.progressBarBg}>
              <View style={[styles.progressBarFill, { width: `${Math.min(100, vitalsScore)}%`, backgroundColor: '#F43F5E' }]} />
            </View>
          </View>

          {/* 2. Tuân thủ uống thuốc */}
          <View style={styles.metricItem}>
            <View style={styles.metricHeader}>
              <View style={styles.metricLabelRow}>
                <View style={[styles.dot, { backgroundColor: '#10B981' }]} />
                <Text style={styles.metricLabel}>Tuân thủ Uống thuốc</Text>
              </View>
              <Text style={[styles.metricValue, { color: '#10B981' }]}>{adherenceScore}%</Text>
            </View>
            <View style={styles.progressBarBg}>
              <View style={[styles.progressBarFill, { width: `${Math.min(100, adherenceScore)}%`, backgroundColor: '#10B981' }]} />
            </View>
          </View>

          {/* 3. Tiêm chủng & Y tế định kỳ */}
          <View style={styles.metricItem}>
            <View style={styles.metricHeader}>
              <View style={styles.metricLabelRow}>
                <View style={[styles.dot, { backgroundColor: '#6366F1' }]} />
                <Text style={styles.metricLabel}>Tiêm chủng & Khám</Text>
              </View>
              <Text style={[styles.metricValue, { color: '#6366F1' }]}>{vaccineScore}%</Text>
            </View>
            <View style={styles.progressBarBg}>
              <View style={[styles.progressBarFill, { width: `${Math.min(100, vaccineScore)}%`, backgroundColor: '#6366F1' }]} />
            </View>
          </View>
        </View>
      </View>

      {/* Footer Info */}
      <View style={styles.footerRow}>
        <Text style={styles.footerText}>
          <AppIcon name="lightbulb-on-outline" /> <Text style={styles.footerBold}>Nhận định AI:</Text>{' '}
          {adherenceScore >= 80
            ? 'Tuân thủ uống thuốc xuất sắc! Các chỉ số sinh hiệu và lịch uống thuốc đang duy trì ở mức tối ưu.'
            : adherenceScore >= 50
            ? 'Cần chú ý uống đúng giờ các cữ thuốc còn lại trong ngày để đảm bảo hiệu quả điều trị.'
            : 'Đang có cữ thuốc bị trễ hoặc chưa xác nhận. Vui lòng kiểm tra và tuân thủ lịch uống thuốc.'}
        </Text>
        <Text style={styles.arrowText}>➔</Text>
      </View>
    </TouchableOpacity>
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
  titleWrap: {
    flex: 1,
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#6366F1',
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  title: {
    ...typography.h3,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  gradeBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: borderRadius.full,
    borderWidth: 1,
  },
  gradeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  ringsVisualContainer: {
    width: 110,
    height: 110,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringTrack: {
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringOuter: {
    width: 106,
    height: 106,
    borderWidth: 6,
    borderColor: '#FEE2E2',
    borderTopColor: '#F43F5E',
    borderRightColor: '#F43F5E',
  },
  ringMiddle: {
    width: 86,
    height: 86,
    borderWidth: 6,
    borderColor: '#D1FAE5',
    borderTopColor: '#10B981',
    borderRightColor: '#10B981',
    borderBottomColor: '#10B981',
  },
  ringInner: {
    width: 66,
    height: 66,
    borderWidth: 6,
    borderColor: '#E0E7FF',
    borderTopColor: '#6366F1',
    borderLeftColor: '#6366F1',
  },
  ringCenter: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreNumber: {
    fontSize: 16,
    fontWeight: '900',
    lineHeight: 18,
  },
  scoreUnit: {
    fontSize: 9,
    color: colors.textSecondary,
    marginTop: -2,
  },
  scoreSub: {
    fontSize: 7.5,
    fontWeight: '700',
    color: '#64748B',
  },
  metricsColumn: {
    flex: 1,
    marginLeft: spacing.md,
    justifyContent: 'center',
  },
  metricItem: {
    marginBottom: spacing.xs + 3,
  },
  metricHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 3,
  },
  metricLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    marginRight: 6,
  },
  metricLabel: {
    ...typography.caption,
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  metricValue: {
    fontSize: 11,
    fontWeight: '700',
  },
  progressBarBg: {
    height: 6,
    backgroundColor: '#F1F5F9',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
    borderRadius: borderRadius.md,
    marginTop: spacing.xs,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  footerText: {
    flex: 1,
    fontSize: 11,
    color: '#475569',
    lineHeight: 16,
  },
  footerBold: {
    fontWeight: '700',
    color: '#1E293B',
  },
  arrowText: {
    fontSize: 13,
    color: '#6366F1',
    fontWeight: '700',
    marginLeft: 6,
  },
});
