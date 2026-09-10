import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import { Header } from '../../components/common/Header';
import { HealthCard } from '../../components/common/HealthCard';
import { WarningBadge } from '../../components/common/WarningBadge';
import { Button } from '../../components/common/Button';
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
              <Text style={styles.subNote}>({item.glucose_state || item.glucoseState || 'Lúc đói'})</Text>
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

  return (
    <View style={styles.container}>
      <Header
        title="Nhật ký Sinh hiệu"
        subtitle="Theo dõi chỉ số y tế định kỳ"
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
