import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import { Header } from '../../components/common/Header';
import { LoadingState } from '../../components/common/LoadingState';
import { TrendChart, ChartDataPoint } from '../../components/common/TrendChart';
import { AddExpenseModal } from './AddExpenseModal';
import { AddInsuranceModal } from './AddInsuranceModal';
import { FamilyModal } from '../family/FamilyModal';
import { useFamily } from '../../context/FamilyContext';
import { expensesService } from '../../api/expenses.service';
import { insuranceService } from '../../api/insurance.service';
import { FamilyExpenseStats, HealthInsurance } from '../../types';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';

export const ExpensesScreen: React.FC = () => {
  const { activeMember } = useFamily();
  const [stats, setStats] = useState<FamilyExpenseStats | null>(null);
  const [insurance, setInsurance] = useState<HealthInsurance | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showAddExpenseModal, setShowAddExpenseModal] = useState(false);
  const [showAddInsuranceModal, setShowAddInsuranceModal] = useState(false);
  const [showFamilyModal, setShowFamilyModal] = useState(false);

  const fetchData = useCallback(async () => {
    if (!activeMember?.familyId) return;
    setLoading(true);
    try {
      const statsData = await expensesService.getFamilyExpensesStats(activeMember.familyId);
      setStats(statsData);

      if (activeMember.memberId) {
        const insData = await insuranceService.getMemberInsurance(activeMember.memberId);
        setInsurance(insData);
      }
    } catch (e) {
      console.warn('Lỗi lấy dữ liệu chi phí & BHYT:', e);
    } finally {
      setLoading(false);
    }
  }, [activeMember]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchData();
    setRefreshing(false);
  };

  const formatVND = (num: number) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num || 0);
  };

  // Convert breakdown stats into chart format
  const getCategoryChartData = (): ChartDataPoint[] => {
    if (!stats?.overall) return [];
    return [
      { label: 'Tiền khám', value: stats.overall.total_consultation, warningLevel: 'normal' },
      { label: 'Xét nghiệm', value: stats.overall.total_lab_tests, warningLevel: 'normal' },
      { label: 'Tiền thuốc', value: stats.overall.total_medicine, warningLevel: 'normal' },
      { label: 'BHYT chi trả', value: stats.overall.total_insurance_covered, warningLevel: 'normal' },
    ];
  };

  return (
    <View style={styles.container}>
      <Header
        title="Quản lý Chi phí & BHYT"
        subtitle="Thống kê chi tiêu y tế gia đình"
        showMemberSelector
        onMemberSelectorPress={() => setShowFamilyModal(true)}
        rightAction={
          <TouchableOpacity style={styles.addIconBtn} onPress={() => setShowAddExpenseModal(true)}>
            <Text style={styles.addIconText}>+</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
      >
        {loading && !refreshing ? (
          <LoadingState message="Đang thống kê chi phí y tế..." />
        ) : (
          <>
            {/* Widget Thẻ BHYT */}
            <View style={[styles.cardWidget, shadows.soft]}>
              <View style={styles.cardWidgetHeader}>
                <View style={styles.bhytTag}>
                  <Text style={styles.bhytTagText}>💳 BẢO HIỂM Y TẾ (BHYT)</Text>
                </View>
                <TouchableOpacity onPress={() => setShowAddInsuranceModal(true)}>
                  <Text style={styles.editCardText}>{insurance ? 'Cập nhật' : '+ Thêm thẻ'}</Text>
                </TouchableOpacity>
              </View>

              {insurance ? (
                <View style={styles.insuranceMeta}>
                  <Text style={styles.cardNumberText}>{insurance.card_number}</Text>
                  <Text style={styles.cardSub}>Nơi KCB ban đầu: <Text style={styles.boldText}>{insurance.registered_hospital}</Text></Text>
                  <Text style={styles.cardSub}>Hạn sử dụng: <Text style={styles.boldText}>{insurance.expiry_date}</Text></Text>
                </View>
              ) : (
                <Text style={styles.noCardText}>Chưa có thông tin thẻ BHYT cho thành viên này.</Text>
              )}
            </View>

            {/* Thống kê Tổng chi phí y tế */}
            {stats?.overall && (
              <View style={styles.summaryContainer}>
                <View style={styles.heroExpenseBox}>
                  <Text style={styles.heroExpenseLabel}>Tổng tiền tự trả (Out-of-pocket):</Text>
                  <Text style={styles.heroExpenseValue}>{formatVND(stats.overall.total_out_of_pocket)}</Text>
                </View>

                <View style={styles.expenseGrid}>
                  <View style={styles.gridItem}>
                    <Text style={styles.gridLabel}>🩺 Tiền khám bệnh</Text>
                    <Text style={styles.gridValue}>{formatVND(stats.overall.total_consultation)}</Text>
                  </View>

                  <View style={styles.gridItem}>
                    <Text style={styles.gridLabel}>🧪 Tiền xét nghiệm</Text>
                    <Text style={styles.gridValue}>{formatVND(stats.overall.total_lab_tests)}</Text>
                  </View>

                  <View style={styles.gridItem}>
                    <Text style={styles.gridLabel}>💊 Tiền thuốc</Text>
                    <Text style={styles.gridValue}>{formatVND(stats.overall.total_medicine)}</Text>
                  </View>

                  <View style={styles.gridItem}>
                    <Text style={styles.gridLabel}>🛡️ BHYT chi trả</Text>
                    <Text style={[styles.gridValue, { color: colors.secondary }]}>{formatVND(stats.overall.total_insurance_covered)}</Text>
                  </View>
                </View>
              </View>
            )}

            {/* Biểu đồ phân bổ chi phí */}
            {stats?.overall && (
              <TrendChart
                title="Phân bổ Chi phí Y tế Gia đình"
                data={getCategoryChartData()}
                unit="VNĐ"
                type="bar"
              />
            )}

            {/* Bảng phân bổ theo thành viên */}
            {stats?.memberBreakdown && stats.memberBreakdown.length > 0 && (
              <View style={styles.breakdownSection}>
                <Text style={styles.sectionTitle}>Chi phí theo thành viên gia đình:</Text>
                {stats.memberBreakdown.map((m) => (
                  <View key={m.member_id} style={styles.memberRow}>
                    <Text style={styles.memberName}>{m.display_name}</Text>
                    <Text style={styles.memberTotal}>{formatVND(m.member_total)}</Text>
                  </View>
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>

      <AddExpenseModal
        visible={showAddExpenseModal}
        onClose={() => setShowAddExpenseModal(false)}
        onSuccess={() => fetchData()}
      />

      <AddInsuranceModal
        visible={showAddInsuranceModal}
        onClose={() => setShowAddInsuranceModal(false)}
        onSuccess={() => fetchData()}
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
  },
  scrollContent: {
    padding: spacing.md,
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
  cardWidget: {
    backgroundColor: '#0f172a',
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  cardWidgetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  bhytTag: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 2,
    borderRadius: borderRadius.sm,
  },
  bhytTagText: {
    color: colors.textInverted,
    fontSize: 11,
    fontWeight: '700',
  },
  editCardText: {
    ...typography.caption,
    color: colors.secondary,
    fontWeight: '600',
  },
  insuranceMeta: {
    marginTop: spacing.xs,
  },
  cardNumberText: {
    ...typography.h2,
    color: '#38bdf8',
    letterSpacing: 2,
    marginBottom: 4,
  },
  cardSub: {
    ...typography.caption,
    color: '#94a3b8',
    marginBottom: 2,
  },
  boldText: {
    color: '#f8fafc',
    fontWeight: '600',
  },
  noCardText: {
    ...typography.caption,
    color: '#94a3b8',
    fontStyle: 'italic',
  },
  summaryContainer: {
    marginBottom: spacing.md,
  },
  heroExpenseBox: {
    backgroundColor: colors.primaryLight,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.primary + '30',
  },
  heroExpenseLabel: {
    ...typography.caption,
    color: colors.primaryDark,
    fontWeight: '600',
  },
  heroExpenseValue: {
    ...typography.h1,
    color: colors.primaryDark,
    marginTop: 2,
  },
  expenseGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  gridItem: {
    width: '48%',
    backgroundColor: colors.surface,
    padding: spacing.sm + 2,
    borderRadius: borderRadius.md,
    marginBottom: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
  },
  gridLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  gridValue: {
    ...typography.bodyBold,
    color: colors.textPrimary,
    marginTop: 2,
  },
  breakdownSection: {
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: spacing.md,
  },
  sectionTitle: {
    ...typography.bodyBold,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  memberRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs + 2,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceSecondary,
  },
  memberName: {
    ...typography.bodyRegular,
    color: colors.textPrimary,
  },
  memberTotal: {
    ...typography.bodyBold,
    color: colors.primary,
  },
});
