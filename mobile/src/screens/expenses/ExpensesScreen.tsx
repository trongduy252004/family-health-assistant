import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  Modal,
  Image,
  Platform,
} from 'react-native';
import { Header } from '../../components/common/Header';
import { LoadingState } from '../../components/common/LoadingState';
import { AddExpenseModal } from './AddExpenseModal';
import { AddInsuranceModal } from './AddInsuranceModal';
import { AIFinanceModal } from '../../components/common/AIFinanceModal';
import { FamilyModal } from '../family/FamilyModal';
import { useFamily } from '../../context/FamilyContext';
import { useSeniorMode } from '../../context/SeniorModeContext';
import { expensesService } from '../../api/expenses.service';
import { insuranceService } from '../../api/insurance.service';
import { FamilyExpenseStats, HealthInsurance, MedicalExpense } from '../../types';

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

  // Dropdown filter state
  const [selectedMemberFilter, setSelectedMemberFilter] = useState('Tất cả');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('Tất cả');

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

  // Dynamic 12 months bar chart data calculated from real user expenses
  const currentMonthIdx = new Date().getMonth();
  const monthLabels = ['Th 1', 'Th 2', 'Th 3', 'Th 4', 'Th 5', 'Th 6', 'Th 7', 'Th 8', 'Th 9', 'Th 10', 'Th 11', 'Th 12'];
  const monthlySums = Array(12).fill(0);
  const monthlyCategoryTotals: Record<number, { consultation: number; medicine: number; lab: number }> = {};

  for (let i = 0; i < 12; i++) {
    monthlyCategoryTotals[i] = { consultation: 0, medicine: 0, lab: 0 };
  }

  memberExpenses.forEach((exp) => {
    const rawDate = exp.expense_date;
    if (rawDate) {
      const d = new Date(rawDate);
      if (!isNaN(d.getTime())) {
        const m = d.getMonth();
        const consultation = Number(exp.consultation_fee || 0);
        const medicine = Number(exp.medicine_fee || 0);
        const lab = Number(exp.lab_test_fee || 0);
        const total = Number(exp.total_amount || exp.amount || 0);
        const expCat = exp.category;

        monthlyCategoryTotals[m].consultation += consultation;
        monthlyCategoryTotals[m].medicine += medicine;
        monthlyCategoryTotals[m].lab += lab;

        if (selectedCategoryFilter === 'Tất cả') {
          monthlySums[m] += total > 0 ? total : (consultation + medicine + lab);
        } else if (selectedCategoryFilter === 'Khám bệnh' || selectedCategoryFilter === 'Khám') {
          if (expCat === 'Khám bệnh' || expCat === 'Khám') {
            monthlySums[m] += total > 0 ? total : consultation;
          } else if (!expCat && consultation > 0) {
            monthlySums[m] += consultation;
          }
        } else if (selectedCategoryFilter === 'Mua thuốc' || selectedCategoryFilter === 'Thuốc') {
          if (expCat === 'Mua thuốc' || expCat === 'Thuốc') {
            monthlySums[m] += total > 0 ? total : medicine;
          } else if (!expCat && medicine > 0) {
            monthlySums[m] += medicine;
          }
        } else if (selectedCategoryFilter === 'Xét nghiệm') {
          if (expCat === 'Xét nghiệm') {
            monthlySums[m] += total > 0 ? total : lab;
          } else if (!expCat && lab > 0) {
            monthlySums[m] += lab;
          }
        } else {
          if (expCat === selectedCategoryFilter) {
            monthlySums[m] += total;
          }
        }
      }
    }
  });

  const maxMonthSum = Math.max(...monthlySums, 0);

  const monthsList = monthLabels.map((label, idx) => {
    const sum = monthlySums[idx];
    const height = maxMonthSum > 0 && sum > 0 ? Math.round((sum / maxMonthSum) * 100) : 0;

    let color = '#10B981';
    if (selectedCategoryFilter !== 'Tất cả') {
      const matchCat = EXPENSE_CATEGORY_FILTER_OPTIONS.find((c) => c.id === selectedCategoryFilter);
      if (matchCat) color = matchCat.color;
    } else {
      const cat = monthlyCategoryTotals[idx];
      if (cat.consultation > cat.medicine && cat.consultation > cat.lab) color = '#EF4444';
      else if (cat.medicine > cat.consultation && cat.medicine > cat.lab) color = '#3B82F6';
      else if (cat.lab > cat.consultation && cat.lab > cat.medicine) color = '#F59E0B';
    }

    return {
      label,
      height,
      color,
      highlighted: idx === currentMonthIdx,
    };
  });

  return (
    <View style={styles.container}>
      {/* Top Bar Header */}
      <View style={styles.topHeader}>
        <View style={[styles.headerLeftGroup, onClose ? { flexDirection: 'row', alignItems: 'center' } : null]}>
          {onClose && (
            <TouchableOpacity
              style={{ marginRight: 12, paddingVertical: 4, paddingRight: 4 }}
              onPress={onClose}
              activeOpacity={0.7}
            >
              <Text style={{ fontSize: 22, color: '#111827', fontWeight: '600' }}>←</Text>
            </TouchableOpacity>
          )}
          <View style={{ flex: 1 }}>
            <Text style={[styles.pageTitle, { fontSize: scaleFont(22) }]}>Chi phí & bảo hiểm</Text>
            <Text style={[styles.pageSubtitle, { fontSize: scaleFont(13) }]}>
              {activeMember?.displayName ? `${activeMember.displayName} · 2026` : 'Toàn gia đình · 2026'}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.addHeaderBtn}
          onPress={() => setShowAddExpenseModal(true)}
          activeOpacity={0.7}
        >
          <Text style={[styles.addHeaderBtnText, { fontSize: scaleFont(14) }]}>+ Thêm</Text>
        </TouchableOpacity>
      </View>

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

            {/* PHẦN CHI PHÍ THEO THÁNG (Thẻ trắng bo góc chứa biểu đồ) */}
            <View style={styles.chartCard}>
              <Text style={styles.sectionTitle}>Chi phí theo tháng</Text>

              {/* Hai menu thả xuống (dropdown) màu xám nhạt */}
              <View style={styles.filterDropdownRow}>
                <TouchableOpacity style={styles.filterDropdownChip} onPress={() => setShowFamilyModal(true)}>
                  <Text style={styles.filterDropdownText}>
                    Thành viên: {activeMember?.displayName || 'Tất cả'}
                  </Text>
                  <Text style={styles.filterDropdownArrow}>▾</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.filterDropdownChip}
                  onPress={() => setShowCategoryModal(true)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.filterDropdownText}>Loại chi phí: {selectedCategoryFilter}</Text>
                  <Text style={styles.filterDropdownArrow}>▾</Text>
                </TouchableOpacity>
              </View>

              {/* Biểu đồ cột (12 tháng Th 1 -> Th 12) */}
              <View style={styles.barChartContainer}>
                <View style={styles.barsRow}>
                  {monthsList.map((m, idx) => (
                    <View key={idx} style={styles.barColumnGroup}>
                      <View style={styles.barTrack}>
                        <View
                          style={[
                            styles.barFill,
                            {
                              height: `${m.height}%`,
                              backgroundColor: m.color,
                            },
                            m.highlighted && styles.barHighlighted,
                          ]}
                        />
                      </View>
                      <Text style={[styles.barMonthText, m.highlighted && styles.barMonthHighlight]}>
                        {m.label}
                      </Text>
                    </View>
                  ))}
                </View>

                {/* Chú thích biểu đồ (Legend) */}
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
                    <Text style={styles.legendText}>Tổng</Text>
                  </View>
                </View>
              </View>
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
          <View style={styles.categoryModalCard}>
            <Text style={styles.categoryModalTitle}>Chọn loại chi phí</Text>
            <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
              {EXPENSE_CATEGORY_FILTER_OPTIONS.map((cat) => {
                const isSelected = selectedCategoryFilter === cat.id;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={[styles.categoryOptionItem, isSelected && styles.categoryOptionItemActive]}
                    onPress={() => {
                      setSelectedCategoryFilter(cat.id);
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
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'ios' ? 50 : 20,
    paddingBottom: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerLeftGroup: {
    flex: 1,
  },
  pageTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#111827',
  },
  pageSubtitle: {
    fontSize: 13,
    fontWeight: '500',
    color: '#9CA3AF',
    marginTop: 2,
  },
  addHeaderBtn: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addHeaderBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#059669',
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
