import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { Header } from '../../components/common/Header';
import { WarningBadge } from '../../components/common/WarningBadge';
import { TrendChart, ChartDataPoint } from '../../components/common/TrendChart';
import { LoadingState, EmptyState } from '../../components/common/LoadingState';
import { AddVitalModal } from './AddVitalModal';
import { FamilyModal } from '../family/FamilyModal';
import { useFamily } from '../../context/FamilyContext';
import { vitalsService } from '../../api/vitals.service';
import { VitalSign } from '../../types';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';

export const VitalsScreen: React.FC = () => {
  const { activeMember } = useFamily();
  const [vitals, setVitals] = useState<VitalSign[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showFamilyModal, setShowFamilyModal] = useState(false);
  const [timeframe, setTimeframe] = useState<'7d' | '1m' | '3m' | '1y'>('7d');

  const fetchVitals = useCallback(async () => {
    if (!activeMember?.memberId) return;
    setLoading(true);
    try {
      const data = await vitalsService.getMemberVitalSigns(activeMember.memberId);
      setVitals(data);
    } catch (e) {
      console.warn('Lỗi lấy danh sách sinh hiệu:', e);
    } finally {
      setLoading(false);
    }
  }, [activeMember]);

  useEffect(() => {
    fetchVitals();
  }, [fetchVitals]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchVitals();
    setRefreshing(false);
  };

  // Convert vitals data into TrendChart format
  const getChartPoints = (): ChartDataPoint[] => {
    if (!vitals || vitals.length === 0) return [];
    
    // Sort oldest to newest for chart
    const sorted = [...vitals].sort((a, b) => {
      const da = new Date(a.measured_at || a.measuredAt || 0).getTime();
      const db = new Date(b.measured_at || b.measuredAt || 0).getTime();
      return da - db;
    });

    return sorted.map((v) => {
      const dateStr = v.measured_at || v.measuredAt || '';
      const d = new Date(dateStr);
      const label = isNaN(d.getTime()) ? '' : `${d.getDate()}/${d.getMonth() + 1}`;
      return {
        label,
        value: v.systolic_bp || v.systolicBp || v.blood_glucose || v.bloodGlucose || 0,
        warningLevel: v.warning_level || v.warningLevel || 'normal',
      };
    });
  };

  const renderVitalItem = ({ item }: { item: VitalSign }) => {
    const measuredDate = item.measured_at || item.measuredAt || '';
    const warningLevel = item.warning_level || item.warningLevel || 'normal';

    return (
      <View style={styles.historyCard}>
        <View style={styles.cardTop}>
          <Text style={styles.dateText}>📅 {new Date(measuredDate).toLocaleString('vi-VN')}</Text>
          <WarningBadge level={warningLevel} size="sm" />
        </View>

        <View style={styles.metricsGrid}>
          {item.systolic_bp || item.systolicBp ? (
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>Huyết áp</Text>
              <Text style={styles.metricValue}>
                {item.systolic_bp || item.systolicBp}/{item.diastolic_bp || item.diastolicBp} <Text style={styles.unit}>mmHg</Text>
              </Text>
            </View>
          ) : null}

          {item.blood_glucose || item.bloodGlucose ? (
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>Đường huyết</Text>
              <Text style={styles.metricValue}>
                {item.blood_glucose || item.bloodGlucose} <Text style={styles.unit}>mg/dL</Text>
              </Text>
              <Text style={styles.subNote}>({item.glucose_state || item.glucoseState || 'fasting'})</Text>
            </View>
          ) : null}

          {item.heart_rate || item.heartRate ? (
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>Nhịp tim</Text>
              <Text style={styles.metricValue}>
                {item.heart_rate || item.heartRate} <Text style={styles.unit}>bpm</Text>
              </Text>
            </View>
          ) : null}

          {item.bmi ? (
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>BMI (Thể trạng)</Text>
              <Text style={styles.metricValue}>
                {item.bmi} <Text style={styles.unit}>kg/m²</Text>
              </Text>
            </View>
          ) : null}
        </View>

        {item.notes ? <Text style={styles.notesText}>📝 {item.notes}</Text> : null}
      </View>
    );
  };

  const chartData = getChartPoints();

  return (
    <View style={styles.container}>
      <Header
        title="Nhật ký Sinh hiệu"
        subtitle="Theo dõi & Biểu đồ xu hướng chỉ số"
        showMemberSelector
        onMemberSelectorPress={() => setShowFamilyModal(true)}
        rightAction={
          <TouchableOpacity style={styles.addIconBtn} onPress={() => setShowAddModal(true)}>
            <Text style={styles.addIconText}>+</Text>
          </TouchableOpacity>
        }
      />

      <View style={styles.body}>
        {loading && !refreshing ? (
          <LoadingState message="Đang tải lịch sử chỉ số sinh hiệu..." />
        ) : vitals.length === 0 ? (
          <EmptyState
            title="Chưa có dữ liệu lịch sử"
            description="Chưa tìm thấy chỉ số sinh hiệu nào cho thành viên này."
            actionTitle="+ Ghi nhận ngay"
            onAction={() => setShowAddModal(true)}
          />
        ) : (
          <FlatList
            data={vitals}
            keyExtractor={(item) => item.id}
            renderItem={renderVitalItem}
            contentContainerStyle={styles.listContent}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
            ListHeaderComponent={
              <View style={styles.chartSection}>
                <View style={styles.timeframeRow}>
                  <TouchableOpacity
                    style={[styles.tfBtn, timeframe === '7d' && styles.tfBtnActive]}
                    onPress={() => setTimeframe('7d')}
                  >
                    <Text style={[styles.tfText, timeframe === '7d' && styles.tfTextActive]}>7 ngày</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.tfBtn, timeframe === '1m' && styles.tfBtnActive]}
                    onPress={() => setTimeframe('1m')}
                  >
                    <Text style={[styles.tfText, timeframe === '1m' && styles.tfTextActive]}>1 tháng</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.tfBtn, timeframe === '3m' && styles.tfBtnActive]}
                    onPress={() => setTimeframe('3m')}
                  >
                    <Text style={[styles.tfText, timeframe === '3m' && styles.tfTextActive]}>3 tháng</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.tfBtn, timeframe === '1y' && styles.tfBtnActive]}
                    onPress={() => setTimeframe('1y')}
                  >
                    <Text style={[styles.tfText, timeframe === '1y' && styles.tfTextActive]}>1 năm</Text>
                  </TouchableOpacity>
                </View>

                {chartData.length > 0 && (
                  <TrendChart
                    title={`Xu hướng chỉ số (${timeframe.toUpperCase()})`}
                    data={chartData}
                    unit="mmHg / mg/dL"
                    type="line"
                  />
                )}

                <Text style={styles.historyListTitle}>Lịch sử đo ghi nhận:</Text>
              </View>
            }
          />
        )}
      </View>

      <AddVitalModal
        visible={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSuccess={() => fetchVitals()}
      />
      <FamilyModal visible={showFamilyModal} onClose={() => setShowFamilyModal(false)} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  body: {
    flex: 1,
    paddingHorizontal: spacing.md,
  },
  addIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addIconText: {
    color: colors.textInverted,
    fontSize: 22,
    fontWeight: '600',
    lineHeight: 24,
  },
  listContent: {
    paddingVertical: spacing.md,
  },
  chartSection: {
    marginBottom: spacing.md,
  },
  timeframeRow: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    padding: 4,
    borderRadius: borderRadius.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tfBtn: {
    flex: 1,
    paddingVertical: spacing.xs,
    alignItems: 'center',
    borderRadius: borderRadius.sm,
  },
  tfBtnActive: {
    backgroundColor: colors.primaryLight,
  },
  tfText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  tfTextActive: {
    color: colors.primaryDark,
    fontWeight: '700',
  },
  historyListTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  historyCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.soft,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    paddingBottom: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceSecondary,
  },
  dateText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  metricItem: {
    width: '48%',
    backgroundColor: colors.background,
    padding: spacing.sm,
    borderRadius: borderRadius.md,
    marginBottom: spacing.xs,
  },
  metricLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  metricValue: {
    ...typography.h3,
    color: colors.textPrimary,
    marginTop: 2,
  },
  unit: {
    fontSize: 12,
    fontWeight: '400',
    color: colors.textSecondary,
  },
  subNote: {
    ...typography.caption,
    fontSize: 10,
    color: colors.textMuted,
  },
  notesText: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    fontStyle: 'italic',
  },
});
