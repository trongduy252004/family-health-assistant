import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Modal,
  Image,
} from 'react-native';
import { Header } from '../../components/common/Header';
import { LoadingState } from '../../components/common/LoadingState';
import { MemberSelectorBar } from '../../components/common/MemberSelectorBar';
import { AddExpenseModal } from './AddExpenseModal';
import { AddInsuranceModal } from './AddInsuranceModal';
import { AIFinanceModal } from '../../components/common/AIFinanceModal';
import { FamilyModal } from '../family/FamilyModal';
import { useFamily } from '../../context/FamilyContext';
import { useSeniorMode } from '../../context/SeniorModeContext';
import { expensesService } from '../../api/expenses.service';
import { insuranceService } from '../../api/insurance.service';
import { FamilyExpenseStats, HealthInsurance, MedicalExpense } from '../../types';
import { colors, spacing } from '../../theme';

const EXPENSE_CATEGORY_FILTER_OPTIONS: { id: string; label: string; icon: string; color: string }[] = [
  { id: 'Tất cả', label: 'Tất cả loại chi phí', icon: '📊', color: '#10B981' },
  { id: 'Khám bệnh', label: 'Khám bệnh', icon: '🩺', color: '#EF4444' },
  { id: 'Mua thuốc', label: 'Mua thuốc', icon: '💊', color: '#3B82F6' },
  { id: 'Xét nghiệm', label: 'Xét nghiệm', icon: '🧪', color: '#F59E0B' },
  { id: 'Tiền viện phí', label: 'Tiền viện phí', icon: '🏥', color: '#8B5CF6' },
  { id: 'Tiêm phòng', label: 'Tiêm phòng', icon: '💉', color: '#EC4899' },
  { id: 'Thiết bị y tế', label: 'Thiết bị y tế', icon: '🩻', color: '#06B6D4' },
  { id: 'Bảo hiểm', label: 'Bảo hiểm', icon: '🛡️', color: '#10B981' },
  { id: 'Khác', label: 'Khác', icon: '📋', color: '#6B7280' },
];

interface ExpensesScreenProps {
  onClose?: () => void;
}

export const ExpensesScreen: React.FC<ExpensesScreenProps> = ({ onClose }) => {
  const { activeMember } = useFamily();
  const { scaleFont } = useSeniorMode();
  const [stats, setStats] = useState<FamilyExpenseStats | null>(null);
  const [insurance, setInsurance] = useState<HealthInsurance | null>(null);
  const [memberExpenses, setMemberExpenses] = useState<MedicalExpense[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showAddExpenseModal, setShowAddExpenseModal] = useState(false);
  const [showAddInsuranceModal, setShowAddInsuranceModal] = useState(false);
  const [showFamilyModal, setShowFamilyModal] = useState(false);
  const [showInsuranceImageModal, setShowInsuranceImageModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [showAIFinanceModal, setShowAIFinanceModal] = useState(false);

  // Trạng thái Biểu đồ chi phí
  const [chartMemberId, setChartMemberId] = useState<string>('all');
  const [chartStatType, setChartStatType] = useState<'total' | 'category'>('total');
  const [chartSelectedCategory, setChartSelectedCategory] = useState<string>('Tất cả');
  const [chartTimeMode, setChartTimeMode] = useState<'year' | 'month'>('year');
  const [chartYear, setChartYear] = useState<number>(new Date().getFullYear());
  const [chartMonth, setChartMonth] = useState<number>(new Date().getMonth());
  const [showTimePickerModal, setShowTimePickerModal] = useState<boolean>(false);

  const fetchData = useCallback(async () => {
    if (!activeMember?.familyId) return;
    setLoading(true);
    try {
      const statsData = await expensesService.getFamilyExpensesStats(activeMember.familyId);
      setStats(statsData);

      if (activeMember.memberId) {
        const insData = await insuranceService.getMemberInsurance(activeMember.memberId);
        setInsurance(insData);

        const expData = await expensesService.getMemberExpenses(activeMember.memberId);
        setMemberExpenses(expData.expenses || []);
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

  const formatVND = (num?: number) => {
    const val = num !== undefined && num !== null ? num : 0;
    return new Intl.NumberFormat('vi-VN').format(val) + ' đ';
  };

  // Helper lấy icon và màu cho loại chi phí
  const getCategoryMeta = (catName: string) => {
    const found = EXPENSE_CATEGORY_FILTER_OPTIONS.find(
      (c) => c.id.toLowerCase() === catName.toLowerCase() || c.label.toLowerCase() === catName.toLowerCase()
    );
    if (found && found.id !== 'Tất cả') {
      return { icon: found.icon, color: found.color };
    }
    if (catName.includes('Khám')) return { icon: '🩺', color: '#EF4444' };
    if (catName.includes('Thuốc')) return { icon: '💊', color: '#3B82F6' };
    if (catName.includes('Xét nghiệm')) return { icon: '🧪', color: '#F59E0B' };
    if (catName.includes('viện') || catName.includes('Viện')) return { icon: '🏥', color: '#8B5CF6' };
    if (catName.includes('tiêm') || catName.includes('Tiêm')) return { icon: '💉', color: '#EC4899' };
    if (catName.includes('thiết bị') || catName.includes('Thiết bị')) return { icon: '🩻', color: '#06B6D4' };
    if (catName.includes('bảo hiểm') || catName.includes('Bảo hiểm')) return { icon: '🛡️', color: '#10B981' };
    return { icon: '📋', color: '#6B7280' };
  };

  const currentYear = new Date().getFullYear();
  const currentMonthIdx = new Date().getMonth();

  // Tên thành viên đang được chọn ở biểu đồ
  const chartMemberName = useMemo(() => {
    if (chartMemberId === 'all') return 'Toàn gia đình';
    const m = stats?.memberBreakdown?.find((item) => item.member_id === chartMemberId);
    return m?.display_name || 'Thành viên';
  }, [chartMemberId, stats?.memberBreakdown]);

  // Toàn bộ dữ liệu chi phí gia đình hoặc thành viên hiện tại
  const familyExpensesList: MedicalExpense[] = useMemo(() => {
    if (stats?.allExpenses && stats.allExpenses.length > 0) {
      return stats.allExpenses;
    }
    return memberExpenses;
  }, [stats?.allExpenses, memberExpenses]);

  // Lọc chi phí theo thành viên được chọn
  const chartFilteredExpenses = useMemo(() => {
    if (chartMemberId === 'all') return familyExpensesList;
    return familyExpensesList.filter(
      (e) => e.family_member_id === chartMemberId || (e as any).familyMemberId === chartMemberId
    );
  }, [familyExpensesList, chartMemberId]);

  // Lọc chi phí trong khoảng thời gian đã chọn (năm / tháng)
  const chartExpensesInPeriod = useMemo(() => {
    return chartFilteredExpenses.filter((exp) => {
      const raw = exp.expense_date;
      if (!raw) return false;
      const d = new Date(raw);
      if (isNaN(d.getTime())) return false;
      if (d.getFullYear() !== chartYear) return false;
      if (chartTimeMode === 'month' && d.getMonth() !== chartMonth) return false;
      return true;
    });
  }, [chartFilteredExpenses, chartYear, chartMonth, chartTimeMode]);

  // Tổng hợp dữ liệu biểu đồ 12 tháng (khi chartTimeMode === 'year')
  const monthLabels = ['Th 1', 'Th 2', 'Th 3', 'Th 4', 'Th 5', 'Th 6', 'Th 7', 'Th 8', 'Th 9', 'Th 10', 'Th 11', 'Th 12'];
  const yearChartData = useMemo(() => {
    const monthlySums = Array(12).fill(0);
    const categoryTotals: Record<number, Record<string, number>> = {};
    for (let i = 0; i < 12; i++) categoryTotals[i] = {};

    chartFilteredExpenses.forEach((exp) => {
      const raw = exp.expense_date;
      if (!raw) return;
      const d = new Date(raw);
      if (isNaN(d.getTime()) || d.getFullYear() !== chartYear) return;
      const m = d.getMonth();
      const cat = exp.category || 'Khác';
      const tot = Number(exp.total_amount ?? exp.amount ?? 0);

      categoryTotals[m][cat] = (categoryTotals[m][cat] || 0) + tot;

      if (chartStatType === 'total') {
        monthlySums[m] += tot;
      } else {
        if (chartSelectedCategory === 'Tất cả' || chartSelectedCategory === cat) {
          monthlySums[m] += tot;
        }
      }
    });

    const maxSum = Math.max(...monthlySums, 0);

    const bars = monthLabels.map((label, idx) => {
      const sum = monthlySums[idx];
      const height = maxSum > 0 && sum > 0 ? Math.round((sum / maxSum) * 100) : 0;
      let color = '#10B981';

      if (chartStatType === 'category') {
        if (chartSelectedCategory !== 'Tất cả') {
          color = getCategoryMeta(chartSelectedCategory).color;
        } else {
          // Lấy loại chi phí chiếm nhiều nhất tháng đó
          const cats = categoryTotals[idx];
          let maxCat = '';
          let maxVal = 0;
          Object.entries(cats).forEach(([c, val]) => {
            if (val > maxVal) {
              maxVal = val;
              maxCat = c;
            }
          });
          if (maxCat) color = getCategoryMeta(maxCat).color;
        }
      }

      return {
        label,
        height,
        amount: sum,
        color,
        highlighted: chartYear === currentYear && idx === currentMonthIdx,
      };
    });

    return { bars, totalSum: monthlySums.reduce((a, b) => a + b, 0) };
  }, [chartFilteredExpenses, chartYear, chartStatType, chartSelectedCategory, currentYear, currentMonthIdx]);

  // Tổng hợp dữ liệu biểu đồ theo tuần (khi chartTimeMode === 'month')
  const weekLabels = ['Tuần 1', 'Tuần 2', 'Tuần 3', 'Tuần 4', 'Tuần 5'];
  const monthChartData = useMemo(() => {
    const weeklySums = [0, 0, 0, 0, 0];
    const categoryTotals: Record<number, Record<string, number>> = { 0: {}, 1: {}, 2: {}, 3: {}, 4: {} };

    chartFilteredExpenses.forEach((exp) => {
      const raw = exp.expense_date;
      if (!raw) return;
      const d = new Date(raw);
      if (isNaN(d.getTime()) || d.getFullYear() !== chartYear || d.getMonth() !== chartMonth) return;
      const day = d.getDate();
      let w = 0;
      if (day <= 7) w = 0;
      else if (day <= 14) w = 1;
      else if (day <= 21) w = 2;
      else if (day <= 28) w = 3;
      else w = 4;

      const cat = exp.category || 'Khác';
      const tot = Number(exp.total_amount ?? exp.amount ?? 0);

      categoryTotals[w][cat] = (categoryTotals[w][cat] || 0) + tot;

      if (chartStatType === 'total') {
        weeklySums[w] += tot;
      } else {
        if (chartSelectedCategory === 'Tất cả' || chartSelectedCategory === cat) {
          weeklySums[w] += tot;
        }
      }
    });

    const maxSum = Math.max(...weeklySums, 0);

    const bars = weekLabels.map((label, idx) => {
      const sum = weeklySums[idx];
      const height = maxSum > 0 && sum > 0 ? Math.round((sum / maxSum) * 100) : 0;
      let color = '#10B981';

      if (chartStatType === 'category') {
        if (chartSelectedCategory !== 'Tất cả') {
          color = getCategoryMeta(chartSelectedCategory).color;
        } else {
          const cats = categoryTotals[idx];
          let maxCat = '';
          let maxVal = 0;
          Object.entries(cats).forEach(([c, val]) => {
            if (val > maxVal) {
              maxVal = val;
              maxCat = c;
            }
          });
          if (maxCat) color = getCategoryMeta(maxCat).color;
        }
      }

      return {
        label,
        height,
        amount: sum,
        color,
        highlighted: false,
      };
    });

    return { bars, totalSum: weeklySums.reduce((a, b) => a + b, 0) };
  }, [chartFilteredExpenses, chartYear, chartMonth, chartStatType, chartSelectedCategory]);

  const activeChartBars = chartTimeMode === 'year' ? yearChartData.bars : monthChartData.bars;

  // Thống kê phân bổ theo loại chi phí trong khoảng thời gian đã chọn
  const periodCategoryBreakdown = useMemo(() => {
    const map: Record<string, { count: number; total: number; insurance: number }> = {};
    chartExpensesInPeriod.forEach((exp) => {
      const cat = exp.category || 'Khác';
      const tot = Number(exp.total_amount ?? exp.amount ?? 0);
      const ins = Number(exp.insurance_covered || 0);
      if (!map[cat]) {
        map[cat] = { count: 0, total: 0, insurance: 0 };
      }
      map[cat].count += 1;
      map[cat].total += tot;
      map[cat].insurance += ins;
    });

    return Object.entries(map)
      .map(([category, data]) => ({
        category,
        count: data.count,
        total: data.total,
        insurance_covered: data.insurance,
      }))
      .sort((a, b) => b.total - a.total);
  }, [chartExpensesInPeriod]);

  // Thống kê tổng quan trong khoảng thời gian đã chọn
  const periodTotals = useMemo(() => {
    let outOfPocket = 0;
    let insuranceCovered = 0;
    chartExpensesInPeriod.forEach((exp) => {
      outOfPocket += Number(exp.total_amount ?? exp.amount ?? 0);
      insuranceCovered += Number(exp.insurance_covered || 0);
    });
    return {
      total: outOfPocket + insuranceCovered,
      outOfPocket,
      insuranceCovered,
    };
  }, [chartExpensesInPeriod]);

  return (
    <View style={styles.container}>
      <Header
        title="Chi phí & bảo hiểm"
        subtitle={activeMember?.displayName ? `${activeMember.displayName} · 2026` : 'Toàn gia đình · 2026'}
        showBack={!!onClose}
        onBackPress={onClose}
        showMemberSelector
        onMemberSelectorPress={() => setShowFamilyModal(true)}
        rightAction={
          <TouchableOpacity
            style={styles.addIconBtn}
            onPress={() => setShowAddExpenseModal(true)}
            activeOpacity={0.7}
          >
            <Text style={styles.addIconText}>+</Text>
          </TouchableOpacity>
        }
      />

      <MemberSelectorBar style={{ marginHorizontal: spacing.md, marginTop: spacing.xs, marginBottom: spacing.xs }} />

      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#10B981']} />}
      >
        {loading && !refreshing ? (
          <LoadingState message="Đang tải dữ liệu chi phí y tế & BHYT..." />
        ) : (
          <>
            {/* THẺ TỔNG QUAN CHI PHÍ (Thẻ bo góc màu xanh lá cây đậm) */}
            <View style={styles.heroDarkCard}>
              <Text style={[styles.heroCardLabel, { fontSize: scaleFont(13) }]}>Tổng chi phí y tế (Bao gồm BHYT)</Text>
              <Text style={[styles.heroCardNumber, { fontSize: scaleFont(28) }]}>
                {formatVND(
                  Number(stats?.overall?.total_out_of_pocket || 0) +
                    Number(stats?.overall?.total_insurance_covered || 0)
                )}
              </Text>
              <View style={styles.heroCardSubRow}>
                <Text style={[styles.heroCardSubText, { fontSize: scaleFont(13) }]}>
                  BHYT chi trả{' '}
                  {stats?.overall?.total_insurance_covered !== undefined && stats?.overall?.total_insurance_covered !== null
                    ? formatVND(Number(stats.overall.total_insurance_covered))
                    : '0 đ'}
                </Text>
                <Text style={[styles.heroCardSubText, { fontSize: scaleFont(13) }]}>
                  Gia đình chi{' '}
                  {stats?.overall?.total_out_of_pocket !== undefined && stats?.overall?.total_out_of_pocket !== null
                    ? formatVND(Number(stats.overall.total_out_of_pocket))
                    : '0 đ'}
                </Text>
              </View>
            </View>

            {/* Banner Cố vấn AI Tối ưu BHYT & Viện phí */}
            <TouchableOpacity
              style={styles.aiFinanceBanner}
              onPress={() => setShowAIFinanceModal(true)}
              activeOpacity={0.85}
            >
              <View style={styles.aiFinanceBannerLeft}>
                <Text style={styles.aiFinanceBannerIcon}>🤖</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.aiFinanceBannerTitle}>AI Cố vấn Tối ưu BHYT & Viện phí</Text>
                  <Text style={styles.aiFinanceBannerSub}>
                    Phân tích quyền lợi BHYT đúng tuyến & chiến lược giảm gánh nặng viện phí
                  </Text>
                </View>
              </View>
              <Text style={styles.aiFinanceBannerArrow}>Khám phá ›</Text>
            </TouchableOpacity>

            {/* PHẦN BIỂU ĐỒ CHI PHÍ */}
            <View style={styles.chartCard}>
              {/* Header: Tiêu đề bên trái & Nút chọn thời gian (Tháng / Năm) nằm ngay góc trên bên phải */}
              <View style={styles.chartHeaderRow}>
                <View style={styles.chartHeaderLeft}>
                  <Text style={styles.sectionTitle}>Biểu đồ chi phí</Text>
                  <Text style={styles.chartHeaderSubtitle}>
                    {chartTimeMode === 'year'
                      ? `Năm ${chartYear}`
                      : `Tháng ${chartMonth + 1}/${chartYear}`}
                    {' · '}
                    {chartMemberName}
                  </Text>
                </View>

                {/* Nút chọn thời gian nằm ngay góc trên bên phải */}
                <TouchableOpacity
                  style={styles.timeSelectorTopRightBtn}
                  onPress={() => setShowTimePickerModal(true)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.timeSelectorTopRightIcon}>📅</Text>
                  <Text style={styles.timeSelectorTopRightText}>
                    {chartTimeMode === 'year' ? `Năm ${chartYear}` : `Th ${chartMonth + 1}/${chartYear}`}
                  </Text>
                  <Text style={styles.timeSelectorTopRightArrow}>▾</Text>
                </TouchableOpacity>
              </View>

              {/* 1. Thanh chọn từng thành viên */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.chartMemberPillsScroll}
                contentContainerStyle={styles.chartMemberPillsContent}
              >
                <TouchableOpacity
                  style={[
                    styles.chartMemberPill,
                    chartMemberId === 'all' && styles.chartMemberPillActive,
                  ]}
                  onPress={() => setChartMemberId('all')}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.chartMemberPillText,
                      chartMemberId === 'all' && styles.chartMemberPillTextActive,
                    ]}
                  >
                    👨‍👩‍👧‍👦 Toàn gia đình
                  </Text>
                </TouchableOpacity>

                {stats?.memberBreakdown?.map((m) => {
                  const isSelected = chartMemberId === m.member_id;
                  return (
                    <TouchableOpacity
                      key={m.member_id}
                      style={[styles.chartMemberPill, isSelected && styles.chartMemberPillActive]}
                      onPress={() => setChartMemberId(m.member_id)}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.chartMemberPillText,
                          isSelected && styles.chartMemberPillTextActive,
                        ]}
                      >
                        👤 {m.display_name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* 2. Chuyển chế độ: Theo tổng chi phí | Theo loại chi phí */}
              <View style={styles.chartViewModeRow}>
                <TouchableOpacity
                  style={[
                    styles.chartViewModeTab,
                    chartStatType === 'total' && styles.chartViewModeTabActive,
                  ]}
                  onPress={() => setChartStatType('total')}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.chartViewModeTabText,
                      chartStatType === 'total' && styles.chartViewModeTabTextActive,
                    ]}
                  >
                    💰 Theo tổng chi phí
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.chartViewModeTab,
                    chartStatType === 'category' && styles.chartViewModeTabActive,
                  ]}
                  onPress={() => setChartStatType('category')}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.chartViewModeTabText,
                      chartStatType === 'category' && styles.chartViewModeTabTextActive,
                    ]}
                  >
                    🏷️ Theo loại chi phí
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Nếu chọn Theo loại chi phí: Thanh chọn danh mục chi phí */}
              {chartStatType === 'category' && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.categoryPillsScroll}
                  contentContainerStyle={styles.categoryPillsContent}
                >
                  {EXPENSE_CATEGORY_FILTER_OPTIONS.map((cat) => {
                    const isSelected = chartSelectedCategory === cat.id;
                    return (
                      <TouchableOpacity
                        key={cat.id}
                        style={[
                          styles.categoryPill,
                          isSelected && { backgroundColor: `${cat.color}20`, borderColor: cat.color },
                        ]}
                        onPress={() => setChartSelectedCategory(cat.id)}
                        activeOpacity={0.7}
                      >
                        <Text style={styles.categoryPillIcon}>{cat.icon}</Text>
                        <Text
                          style={[
                            styles.categoryPillText,
                            isSelected && { color: cat.color, fontWeight: '700' },
                          ]}
                        >
                          {cat.id}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}

              {/* 3. Khung hiển thị Biểu đồ cột */}
              <View style={styles.barChartContainer}>
                <View style={styles.barsRow}>
                  {activeChartBars.map((b, idx) => (
                    <View key={idx} style={styles.barColumnGroup}>
                      <View style={styles.barTrack}>
                        <View
                          style={[
                            styles.barFill,
                            {
                              height: `${b.height}%`,
                              backgroundColor: b.color,
                            },
                            b.highlighted && styles.barHighlighted,
                          ]}
                        />
                      </View>
                      <Text style={[styles.barMonthText, b.highlighted && styles.barMonthHighlight]}>
                        {b.label}
                      </Text>
                    </View>
                  ))}
                </View>

                {/* Chú thích biểu đồ khi xem Theo loại chi phí và chọn Tất cả */}
                {chartStatType === 'category' && chartSelectedCategory === 'Tất cả' && (
                  <View style={styles.chartLegendRow}>
                    <View style={styles.legendItem}>
                      <View style={[styles.legendDot, { backgroundColor: '#EF4444' }]} />
                      <Text style={styles.legendText}>Khám bệnh</Text>
                    </View>
                    <View style={styles.legendItem}>
                      <View style={[styles.legendDot, { backgroundColor: '#3B82F6' }]} />
                      <Text style={styles.legendText}>Mua thuốc</Text>
                    </View>
                    <View style={styles.legendItem}>
                      <View style={[styles.legendDot, { backgroundColor: '#F59E0B' }]} />
                      <Text style={styles.legendText}>Xét nghiệm</Text>
                    </View>
                    <View style={styles.legendItem}>
                      <View style={[styles.legendDot, { backgroundColor: '#10B981' }]} />
                      <Text style={styles.legendText}>Khác</Text>
                    </View>
                  </View>
                )}
              </View>

              {/* 4. Tóm tắt số liệu bên dưới biểu đồ */}
              {chartStatType === 'total' ? (
                <View style={styles.chartMetricGrid3}>
                  <View style={[styles.chartMetricBox, { backgroundColor: '#F0FDF4' }]}>
                    <Text style={[styles.chartMetricLabel, { color: '#166534' }]}>Tổng phát sinh</Text>
                    <Text style={[styles.chartMetricValue, { color: '#15803D' }]}>
                      {formatVND(periodTotals.total)}
                    </Text>
                  </View>
                  <View style={[styles.chartMetricBox, { backgroundColor: '#EFF6FF' }]}>
                    <Text style={[styles.chartMetricLabel, { color: '#1E40AF' }]}>BHYT chi trả</Text>
                    <Text style={[styles.chartMetricValue, { color: '#2563EB' }]}>
                      {formatVND(periodTotals.insuranceCovered)}
                    </Text>
                  </View>
                  <View style={[styles.chartMetricBox, { backgroundColor: '#FEF2F2' }]}>
                    <Text style={[styles.chartMetricLabel, { color: '#991B1B' }]}>Gia đình chi</Text>
                    <Text style={[styles.chartMetricValue, { color: '#DC2626' }]}>
                      {formatVND(periodTotals.outOfPocket)}
                    </Text>
                  </View>
                </View>
              ) : (
                <View style={styles.chartCategoryListContainer}>
                  <Text style={styles.chartCategoryListTitle}>
                    Phân bổ loại chi phí ({chartTimeMode === 'year' ? `Năm ${chartYear}` : `Tháng ${chartMonth + 1}/${chartYear}`})
                  </Text>
                  {periodCategoryBreakdown.length === 0 ? (
                    <Text style={styles.emptyStatText}>
                      Không có chi phí trong khoảng thời gian này.
                    </Text>
                  ) : (
                    periodCategoryBreakdown.map((cat, idx) => {
                      const meta = getCategoryMeta(cat.category);
                      const cTotal = cat.total + cat.insurance_covered;
                      const pct = periodTotals.total > 0 ? Math.round((cTotal / periodTotals.total) * 100) : 0;
                      return (
                        <View key={idx} style={styles.categoryStatItem}>
                          <View style={styles.categoryStatTopRow}>
                            <View style={styles.categoryStatTitleGroup}>
                              <View style={[styles.categoryIconBadge, { backgroundColor: `${meta.color}18` }]}>
                                <Text style={styles.categoryIconEmoji}>{meta.icon}</Text>
                              </View>
                              <View>
                                <Text style={styles.categoryTitleText}>{cat.category}</Text>
                                <Text style={styles.categoryCountText}>{cat.count} lần ghi nhận</Text>
                              </View>
                            </View>
                            <View style={{ alignItems: 'flex-end' }}>
                              <Text style={[styles.categoryTotalText, { color: meta.color }]}>
                                {formatVND(cTotal)}
                              </Text>
                              <Text style={styles.categorySubText}>Tự trả: {formatVND(cat.total)}</Text>
                            </View>
                          </View>

                          <View style={styles.statProgressBarTrack}>
                            <View
                              style={[
                                styles.statProgressBarFill,
                                { width: `${Math.min(pct, 100)}%`, backgroundColor: meta.color },
                              ]}
                            />
                          </View>

                          <View style={styles.categoryBottomSubRow}>
                            <Text style={styles.categoryPctLabel}>{pct}% tổng chi phí</Text>
                            {Number(cat.insurance_covered || 0) > 0 ? (
                              <Text style={styles.categoryInsuranceLabel}>
                                🛡️ BHYT: {formatVND(Number(cat.insurance_covered))}
                              </Text>
                            ) : null}
                          </View>
                        </View>
                      );
                    })
                  )}
                </View>
              )}
            </View>

            {/* PHẦN THÔNG TIN BẢO HIỂM (BHYT / Bảo hiểm) */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>BHYT / Bảo hiểm</Text>
            </View>

            {/* Thẻ thông tin BHYT (Thẻ xanh lá cây rất nhạt) */}
            <View style={styles.insuranceCard}>
              <View style={styles.insuranceCardHeader}>
                <View style={styles.insuranceCardTitleGroup}>
                  <Text style={styles.shieldIcon}>🛡️</Text>
                  <Text style={styles.insuranceCardTitle}>
                    {insurance?.card_number ? `BHYT · ${insurance.card_number}` : 'BHYT · Chưa cập nhật'}
                  </Text>
                </View>

                <TouchableOpacity onPress={() => setShowAddInsuranceModal(true)}>
                  <Text style={styles.editInsuranceIcon}>✏️</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.insuranceBodyContent}>
                <Text style={styles.insuranceDetailText}>
                  Nơi đăng ký:{' '}
                  <Text style={styles.insuranceDetailBold}>
                    {insurance?.registered_hospital || 'Chưa cập nhật'}
                  </Text>
                </Text>

                <Text style={styles.insuranceDetailText}>
                  Hết hạn:{' '}
                  <Text style={styles.insuranceDetailBold}>
                    {insurance?.expiry_date ? String(insurance.expiry_date).split('T')[0] : 'Chưa cập nhật'}
                  </Text>
                </Text>

                <TouchableOpacity
                  style={styles.cardImageLinkContainer}
                  onPress={() => {
                    if (insurance?.card_image_url) {
                      setShowInsuranceImageModal(true);
                    } else {
                      setShowAddInsuranceModal(true);
                    }
                  }}
                >
                  <Text style={styles.cardImageLinkText}>
                    {insurance?.card_image_url ? 'Xem ảnh thẻ BHYT' : '+ Thêm / Cập nhật thẻ BHYT'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* DANH SÁCH LỊCH SỬ KHOẢN CHI CHI TIẾT */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>
                Lịch sử khoản chi ({memberExpenses.length})
              </Text>
            </View>

            {memberExpenses.length > 0 ? (
              <View style={{ marginBottom: 14, gap: 10 }}>
                {memberExpenses.map((item) => {
                  const dateDisp = item.expense_date ? String(item.expense_date).split('T')[0] : '';
                  const outAmt = Number(item.total_amount ?? item.amount ?? 0);
                  const insAmt = Number(item.insurance_covered ?? 0);
                  return (
                    <View
                      key={item.id}
                      style={{
                        backgroundColor: '#FFFFFF',
                        borderRadius: 14,
                        padding: 14,
                        borderWidth: 1,
                        borderColor: '#E5E7EB',
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <View style={{ flex: 1, paddingRight: 10 }}>
                        <Text style={{ fontSize: scaleFont(14), fontWeight: '700', color: '#111827' }}>
                          {item.category || 'Chi phí khám chữa bệnh'} · {dateDisp}
                        </Text>
                        {item.notes ? (
                          <Text style={{ fontSize: scaleFont(12), color: '#4B5563', marginTop: 3 }}>
                            {item.notes}
                          </Text>
                        ) : null}
                        {insAmt > 0 ? (
                          <Text style={{ fontSize: scaleFont(11.5), color: '#059669', fontWeight: '600', marginTop: 3 }}>
                            🛡️ BHYT chi trả: {formatVND(insAmt)}
                          </Text>
                        ) : null}
                        {item.medical_record_id || (item as any).medicalRecordId ? (
                          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                            <View style={{ backgroundColor: '#EEF2FF', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: '#C7D2FE' }}>
                              <Text style={{ fontSize: 10.5, color: '#4F46E5', fontWeight: '600' }}>
                                📋 Đồng bộ với hồ sơ bệnh án
                              </Text>
                            </View>
                          </View>
                        ) : null}
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={{ fontSize: scaleFont(14.5), fontWeight: '800', color: '#DC2626' }}>
                          {formatVND(outAmt)}
                        </Text>
                        <TouchableOpacity
                          style={{ marginTop: 6, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: '#FEE2E2' }}
                          onPress={async () => {
                            try {
                              await expensesService.deleteExpense(item.id);
                              fetchData();
                            } catch (e) {
                              console.warn('Lỗi xóa chi phí:', e);
                            }
                          }}
                        >
                          <Text style={{ fontSize: 11, color: '#DC2626', fontWeight: '700' }}>Xóa</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : null}

            {/* NÚT HÀNH ĐỘNG: Ghi nhận khoản chi */}
            <TouchableOpacity
              style={styles.actionCardButton}
              onPress={() => setShowAddExpenseModal(true)}
              activeOpacity={0.8}
            >
              <View style={styles.plusIconCircle}>
                <Text style={styles.plusIconText}>+</Text>
              </View>
              <Text style={styles.actionCardButtonText}>Ghi nhận khoản chi</Text>
            </TouchableOpacity>

            {/* DÒNG CHỮ CHÂN TRANG */}
            <Text style={styles.footerNoteText}>
              Theo dõi chi phí giúp chủ hộ chủ động ngân sách.
            </Text>
          </>
        )}
      </ScrollView>

      {/* Modal Form Ghi nhận Chi phí Y tế */}
      <AddExpenseModal
        visible={showAddExpenseModal}
        onClose={() => setShowAddExpenseModal(false)}
        onSuccess={() => fetchData()}
      />

      {/* Modal Cập nhật Thẻ BHYT */}
      <AddInsuranceModal
        visible={showAddInsuranceModal}
        onClose={() => setShowAddInsuranceModal(false)}
        onSuccess={() => fetchData()}
        initialInsurance={insurance}
      />

      {/* Modal Chọn thành viên gia đình */}
      <FamilyModal visible={showFamilyModal} onClose={() => setShowFamilyModal(false)} />

      {/* Modal xem Ảnh thẻ BHYT */}
      <Modal
        visible={showInsuranceImageModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowInsuranceImageModal(false)}
      >
        <TouchableOpacity
          style={styles.imageModalOverlay}
          activeOpacity={1}
          onPress={() => setShowInsuranceImageModal(false)}
        >
          <TouchableWithoutFeedback>
            <View style={styles.imageModalCard}>
              <Text style={styles.imageModalTitle}>Ảnh thẻ Bảo hiểm Y tế</Text>
              {insurance?.card_image_url ? (
                <Image
                  source={{ uri: insurance.card_image_url }}
                  style={styles.fullCardImage}
                  resizeMode="contain"
                />
              ) : (
                <Text style={styles.noCardImageText}>Chưa có hình ảnh thẻ BHYT.</Text>
              )}
              <TouchableOpacity
                style={styles.closeImageModalBtn}
                onPress={() => setShowInsuranceImageModal(false)}
              >
                <Text style={styles.closeImageModalText}>Đóng</Text>
              </TouchableOpacity>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      {/* Modal Chọn Loại Chi Phí */}
      <Modal
        visible={showCategoryModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCategoryModal(false)}
      >
        <TouchableOpacity
          style={styles.categoryModalOverlay}
          activeOpacity={1}
          onPress={() => setShowCategoryModal(false)}
        >
          <TouchableWithoutFeedback>
            <View style={styles.categoryModalCard}>
              <Text style={styles.categoryModalTitle}>Chọn loại chi phí</Text>
              <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
                {EXPENSE_CATEGORY_FILTER_OPTIONS.map((cat) => {
                  const isSelected = chartSelectedCategory === cat.id;
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      style={[styles.categoryOptionItem, isSelected && styles.categoryOptionItemActive]}
                      onPress={() => {
                        setChartSelectedCategory(cat.id);
                        setShowCategoryModal(false);
                      }}
                    >
                      <Text style={styles.categoryOptionIcon}>{cat.icon}</Text>
                      <Text style={[styles.categoryOptionText, isSelected && styles.categoryOptionTextActive]}>
                        {cat.label}
                      </Text>
                      {isSelected && <Text style={styles.categoryOptionCheck}>✓</Text>}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      {/* Modal Chọn Thời Gian (Tháng / Năm) */}
      <Modal
        visible={showTimePickerModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowTimePickerModal(false)}
      >
        <TouchableOpacity
          style={styles.timeModalOverlay}
          activeOpacity={1}
          onPress={() => setShowTimePickerModal(false)}
        >
          <TouchableWithoutFeedback>
            <View style={styles.timeModalCard}>
              <View style={styles.timeModalHeader}>
                <Text style={styles.timeModalTitle}>Chọn thời gian thống kê</Text>
                <TouchableOpacity onPress={() => setShowTimePickerModal(false)} style={styles.timeModalCloseTouch}>
                  <Text style={styles.timeModalCloseBtn}>✕</Text>
                </TouchableOpacity>
              </View>

              {/* Chuyển chế độ: Theo Năm / Theo Tháng */}
              <View style={styles.timeModeTabs}>
                <TouchableOpacity
                  style={[
                    styles.timeModeTab,
                    chartTimeMode === 'year' && styles.timeModeTabActive,
                  ]}
                  onPress={() => setChartTimeMode('year')}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.timeModeTabText,
                      chartTimeMode === 'year' && styles.timeModeTabTextActive,
                    ]}
                  >
                    📅 Theo Năm
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.timeModeTab,
                    chartTimeMode === 'month' && styles.timeModeTabActive,
                  ]}
                  onPress={() => setChartTimeMode('month')}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.timeModeTabText,
                      chartTimeMode === 'month' && styles.timeModeTabTextActive,
                    ]}
                  >
                    📆 Theo Tháng
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Bộ điều khiển Năm */}
              <View style={styles.yearStepperRow}>
                <TouchableOpacity
                  style={styles.stepperArrowBtn}
                  onPress={() => setChartYear((prev) => prev - 1)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.stepperArrowText}>◀</Text>
                </TouchableOpacity>
                <Text style={styles.stepperYearText}>Năm {chartYear}</Text>
                <TouchableOpacity
                  style={styles.stepperArrowBtn}
                  onPress={() => setChartYear((prev) => prev + 1)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.stepperArrowText}>▶</Text>
                </TouchableOpacity>
              </View>

              {/* Nếu chọn Theo Tháng: Hiện bảng lưới 12 tháng */}
              {chartTimeMode === 'month' ? (
                <View style={styles.monthsGrid}>
                  {Array.from({ length: 12 }, (_, i) => {
                    const isSelected = chartMonth === i;
                    const isCurrent = chartYear === currentYear && i === currentMonthIdx;
                    return (
                      <TouchableOpacity
                        key={i}
                        style={[
                          styles.monthGridItem,
                          isSelected && styles.monthGridItemActive,
                          isCurrent && !isSelected && styles.monthGridItemCurrent,
                        ]}
                        onPress={() => setChartMonth(i)}
                        activeOpacity={0.7}
                      >
                        <Text
                          style={[
                            styles.monthGridItemText,
                            isSelected && styles.monthGridItemTextActive,
                            isCurrent && !isSelected && styles.monthGridItemTextCurrent,
                          ]}
                        >
                          Th {i + 1}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : (
                /* Nếu chọn Theo Năm: Các nút năm nhanh */
                <View style={styles.quickYearsRow}>
                  {[2024, 2025, 2026, 2027].map((yr) => (
                    <TouchableOpacity
                      key={yr}
                      style={[
                        styles.quickYearChip,
                        chartYear === yr && styles.quickYearChipActive,
                      ]}
                      onPress={() => setChartYear(yr)}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.quickYearChipText,
                          chartYear === yr && styles.quickYearChipTextActive,
                        ]}
                      >
                        {yr}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {/* Nút tác vụ nhanh */}
              <View style={styles.timeModalActions}>
                <TouchableOpacity
                  style={styles.quickResetBtn}
                  onPress={() => {
                    setChartYear(currentYear);
                    setChartMonth(currentMonthIdx);
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={styles.quickResetBtnText}>
                    Hôm nay ({currentMonthIdx + 1}/{currentYear})
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.confirmTimeBtn}
                  onPress={() => setShowTimePickerModal(false)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.confirmTimeBtnText}>Xác nhận</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      <AIFinanceModal
        visible={showAIFinanceModal}
        onClose={() => setShowAIFinanceModal(false)}
        stats={stats}
        insurance={insurance}
        expenses={memberExpenses}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  chartHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  chartHeaderLeft: {
    flex: 1,
    marginRight: 8,
  },
  chartHeaderSubtitle: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
    fontWeight: '500',
  },
  timeSelectorTopRightBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  timeSelectorTopRightIcon: {
    fontSize: 13,
    marginRight: 4,
  },
  timeSelectorTopRightText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#065F46',
  },
  timeSelectorTopRightArrow: {
    fontSize: 11,
    color: '#059669',
    marginLeft: 3,
  },
  chartMemberPillsScroll: {
    marginBottom: 12,
  },
  chartMemberPillsContent: {
    gap: 8,
    paddingVertical: 2,
  },
  chartMemberPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  chartMemberPillActive: {
    backgroundColor: '#ECFDF5',
    borderColor: '#10B981',
  },
  chartMemberPillText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#4B5563',
  },
  chartMemberPillTextActive: {
    color: '#059669',
    fontWeight: '700',
  },
  chartViewModeRow: {
    flexDirection: 'row',
    backgroundColor: '#F3F4F6',
    borderRadius: 10,
    padding: 3,
    marginBottom: 12,
  },
  chartViewModeTab: {
    flex: 1,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  chartViewModeTabActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },
  chartViewModeTabText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#6B7280',
  },
  chartViewModeTabTextActive: {
    color: '#059669',
    fontWeight: '700',
  },
  categoryPillsScroll: {
    marginBottom: 12,
  },
  categoryPillsContent: {
    gap: 6,
    paddingVertical: 2,
  },
  categoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  categoryPillIcon: {
    fontSize: 13,
    marginRight: 4,
  },
  categoryPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4B5563',
  },
  chartMetricGrid3: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  chartMetricBox: {
    flex: 1,
    borderRadius: 10,
    padding: 10,
    alignItems: 'center',
  },
  chartMetricLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 3,
    textAlign: 'center',
  },
  chartMetricValue: {
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  chartCategoryListContainer: {
    marginTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 12,
  },
  chartCategoryListTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
    marginBottom: 10,
  },
  categoryStatItem: {
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 8,
  },
  categoryStatTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  categoryStatTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  categoryIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  categoryIconEmoji: {
    fontSize: 18,
  },
  categoryTitleText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#111827',
  },
  categoryCountText: {
    fontSize: 11,
    color: '#6B7280',
    marginTop: 1,
  },
  categoryTotalText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  categorySubText: {
    fontSize: 11,
    color: '#6B7280',
    marginTop: 1,
  },
  categoryBottomSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  categoryPctLabel: {
    fontSize: 11,
    color: '#6B7280',
    fontWeight: '500',
  },
  categoryInsuranceLabel: {
    fontSize: 11,
    color: '#059669',
    fontWeight: '600',
  },
  statProgressBarTrack: {
    height: 6,
    backgroundColor: '#E5E7EB',
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: 2,
  },
  statProgressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  emptyStatText: {
    textAlign: 'center',
    fontSize: 13,
    color: '#6B7280',
    paddingVertical: 14,
  },
  timeModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  timeModalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
  },
  timeModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  timeModalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
  },
  timeModalCloseTouch: {
    padding: 4,
  },
  timeModalCloseBtn: {
    fontSize: 18,
    color: '#9CA3AF',
    fontWeight: '700',
  },
  timeModeTabs: {
    flexDirection: 'row',
    backgroundColor: '#F3F4F6',
    borderRadius: 10,
    padding: 3,
    marginBottom: 14,
  },
  timeModeTab: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  timeModeTabActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },
  timeModeTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6B7280',
  },
  timeModeTabTextActive: {
    color: '#059669',
    fontWeight: '700',
  },
  yearStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  stepperArrowBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  stepperArrowText: {
    fontSize: 13,
    color: '#374151',
    fontWeight: '700',
  },
  stepperYearText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  monthsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  monthGridItem: {
    width: '22.5%',
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#F9FAFB',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  monthGridItemActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  monthGridItemCurrent: {
    borderColor: '#10B981',
    backgroundColor: '#ECFDF5',
  },
  monthGridItemText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
  },
  monthGridItemTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  monthGridItemTextCurrent: {
    color: '#059669',
    fontWeight: '700',
  },
  quickYearsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  quickYearChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#F9FAFB',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  quickYearChipActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  quickYearChipText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
  },
  quickYearChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  timeModalActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  quickResetBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
  },
  quickResetBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#4B5563',
  },
  confirmTimeBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#059669',
    alignItems: 'center',
  },
  confirmTimeBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  aiFinanceBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FAF5FF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E9D5FF',
  },
  aiFinanceBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  aiFinanceBannerIcon: {
    fontSize: 24,
    marginRight: 10,
  },
  aiFinanceBannerTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#6B21A8',
  },
  aiFinanceBannerSub: {
    fontSize: 11,
    color: '#7E22CE',
    marginTop: 2,
    lineHeight: 16,
  },
  aiFinanceBannerArrow: {
    fontSize: 13,
    fontWeight: '700',
    color: '#7E22CE',
    marginLeft: 8,
  },
  categoryModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  categoryModalCard: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
  },
  categoryModalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 16,
    textAlign: 'center',
  },
  categoryOptionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    marginBottom: 6,
    backgroundColor: '#F9FAFB',
  },
  categoryOptionItemActive: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  categoryOptionIcon: {
    fontSize: 18,
    marginRight: 10,
  },
  categoryOptionText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#374151',
    flex: 1,
  },
  categoryOptionTextActive: {
    color: '#059669',
    fontWeight: '700',
  },
  categoryOptionCheck: {
    fontSize: 16,
    fontWeight: '700',
    color: '#059669',
  },
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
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
  body: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 32,
  },
  heroDarkCard: {
    backgroundColor: '#047857', // Dark green header card
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#047857',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 4,
  },
  heroCardLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#D1FAE5',
  },
  heroCardNumber: {
    fontSize: 28,
    fontWeight: '800',
    color: '#FFFFFF',
    marginVertical: 6,
  },
  heroCardSubRow: {
    marginTop: 6,
  },
  heroCardSubText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#ECFDF5',
    marginBottom: 2,
  },
  chartCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 12,
  },
  sectionHeaderRow: {
    marginTop: 4,
    marginBottom: 4,
  },
  filterDropdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  filterDropdownChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
  },
  filterDropdownText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4B5563',
  },
  filterDropdownArrow: {
    fontSize: 12,
    color: '#6B7280',
    marginLeft: 4,
  },
  barChartContainer: {
    paddingTop: 8,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 120,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    paddingBottom: 4,
  },
  barColumnGroup: {
    alignItems: 'center',
    flex: 1,
  },
  barTrack: {
    height: 95,
    width: 14,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  barFill: {
    width: 12,
    borderRadius: 6,
  },
  barHighlighted: {
    width: 14,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: '#047857',
  },
  barMonthText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#9CA3AF',
    marginTop: 4,
  },
  barMonthHighlight: {
    color: '#059669',
    fontWeight: '800',
  },
  chartLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 8,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 4,
  },
  legendText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4B5563',
  },
  insuranceCard: {
    backgroundColor: '#ECFDF5', // Light green background
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  insuranceCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  insuranceCardTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  shieldIcon: {
    fontSize: 20,
    marginRight: 6,
  },
  insuranceCardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#065F46',
  },
  editInsuranceIcon: {
    fontSize: 18,
  },
  insuranceBodyContent: {
    paddingLeft: 26,
  },
  insuranceDetailText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#047857',
    marginBottom: 3,
  },
  insuranceDetailBold: {
    fontWeight: '700',
    color: '#064E3B',
  },
  cardImageLinkContainer: {
    marginTop: 6,
  },
  cardImageLinkText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#059669',
    textDecorationLine: 'underline',
  },
  actionCardButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 16,
    marginBottom: 20,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  plusIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  plusIconText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#059669',
    marginTop: -1,
  },
  actionCardButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#047857',
  },
  footerNoteText: {
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '500',
    color: '#9CA3AF',
    marginBottom: 20,
  },
  imageModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  imageModalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
  },
  imageModalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 14,
  },
  fullCardImage: {
    width: '100%',
    height: 200,
    borderRadius: 8,
    marginBottom: 14,
  },
  noCardImageText: {
    fontSize: 14,
    color: '#6B7280',
    fontStyle: 'italic',
    marginVertical: 20,
  },
  closeImageModalBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: '#F3F4F6',
    borderRadius: 8,
  },
  closeImageModalText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#374151',
  },
});
