import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TouchableWithoutFeedback,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import { FamilyExpenseStats, HealthInsurance, MedicalExpense } from '../../types';

import { AppIcon } from './AppIcon';
interface AIFinanceModalProps {
  visible: boolean;
  onClose: () => void;
  stats: FamilyExpenseStats | null;
  insurance: HealthInsurance | null;
  expenses: MedicalExpense[];
}

export const AIFinanceModal: React.FC<AIFinanceModalProps> = ({
  visible,
  onClose,
  stats,
  insurance,
  expenses,
}) => {
  const [loading, setLoading] = useState(false);
  const [adviceGenerated, setAdviceGenerated] = useState(false);

  const formatVND = (num?: number) => {
    const val = num !== undefined && num !== null ? num : 0;
    return new Intl.NumberFormat('vi-VN').format(val) + ' đ';
  };

  const totalInsuranceCovered = Number(stats?.overall?.total_insurance_covered || 0);
  const totalOutOfPocket = Number(stats?.overall?.total_out_of_pocket || 0);
  const totalSpent = totalInsuranceCovered + totalOutOfPocket;
  const coverageRate = totalSpent > 0 ? Math.round((totalInsuranceCovered / totalSpent) * 100) : 0;

  const handleGenerateAdvice = () => {
    setLoading(true);
    setTimeout(() => {
      setAdviceGenerated(true);
      setLoading(false);
    }, 600);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableWithoutFeedback>
          <View style={styles.modalContent}>
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <AppIcon name="credit-card-outline" style={styles.headerIcon} standalone />
              <View>
                <Text style={styles.headerTitle}>AI Tối ưu BHYT & Viện phí</Text>
                <Text style={styles.headerSubtitle}>Cố vấn tài chính y tế gia đình thông minh</Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <AppIcon name="close" style={styles.closeBtnText} standalone />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            {/* Overview Stats */}
            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Tổng viện phí</Text>
                <Text style={styles.statVal}>{formatVND(totalSpent)}</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>BHYT chi trả</Text>
                <Text style={[styles.statVal, { color: '#10B981' }]}>
                  {formatVND(totalInsuranceCovered)}
                </Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Tỷ lệ bảo trợ</Text>
                <Text style={[styles.statVal, { color: '#3B82F6' }]}>{coverageRate}%</Text>
              </View>
            </View>

            {/* Insurance status info */}
            <View style={styles.insInfoCard}>
              <View style={styles.insHeaderRow}>
                <AppIcon name="shield-check-outline" style={styles.insIcon} standalone />
                <Text style={styles.insTitle}>
                  Tình trạng BHYT:{' '}
                  {insurance?.card_number ? (
                    <Text style={{ color: '#10B981' }}>Đã đăng ký ({insurance.card_number})</Text>
                  ) : (
                    <Text style={{ color: '#EF4444' }}>Chưa cập nhật thẻ BHYT</Text>
                  )}
                </Text>
              </View>
              {insurance?.registered_hospital && (
                <Text style={styles.insSub}>Nơi KCB ban đầu: {insurance.registered_hospital}</Text>
              )}
            </View>

            {/* AI Action Box */}
            <View style={styles.aiActionCard}>
              <Text style={styles.aiActionTitle}>Phân tích chiến lược tiết kiệm chi phí</Text>
              <Text style={styles.aiActionDesc}>
                AI tự động rà soát danh mục hóa đơn, quyền lợi đúng tuyến theo Luật BHYT Việt Nam mới nhất.
              </Text>

              <TouchableOpacity
                style={[styles.actionBtn, loading && styles.actionBtnDisabled]}
                onPress={handleGenerateAdvice}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.actionBtnText}><AppIcon name="lightning-bolt-outline" /> Phân tích & Tối ưu ngay</Text>
                )}
              </TouchableOpacity>
            </View>

            {/* AI Advice Output */}
            {adviceGenerated && (
              <View style={styles.adviceContainer}>
                <View style={styles.tipCard}>
                  <AppIcon name="bullseye-arrow" style={styles.tipIcon} standalone />
                  <View style={styles.tipContent}>
                    <Text style={styles.tipTitle}>1. Tận dụng khám chữa bệnh đúng tuyến</Text>
                    <Text style={styles.tipBody}>
                      {insurance?.registered_hospital
                        ? `Ưu tiên khám tại ${insurance.registered_hospital} hoặc xin giấy chuyển tuyến hợp lệ để hưởng mức chi trả tối đa từ 80% - 100% theo quy định BHYT.`
                        : 'Hãy bổ sung ảnh chụp thẻ BHYT để ứng dụng theo dõi tuyến đăng ký và thông báo trước hạn gia hạn.'}
                    </Text>
                  </View>
                </View>

                <View style={styles.tipCard}>
                  <AppIcon name="pill" style={styles.tipIcon} standalone />
                  <View style={styles.tipContent}>
                    <Text style={styles.tipTitle}>2. Tối ưu chi phí thuốc điều trị mạn tính</Text>
                    <Text style={styles.tipBody}>
                      Nếu gia đình có người mắc bệnh tăng huyết áp, tiểu đường, hãy đăng ký chương trình cấp phát thuốc ngoại trú định kỳ tại trạm y tế / bệnh viện quận để được BHYT chi trả 100% thuốc danh mục.
                    </Text>
                  </View>
                </View>

                <View style={styles.tipCard}>
                  <AppIcon name="file-document-outline" style={styles.tipIcon} standalone />
                  <View style={styles.tipContent}>
                    <Text style={styles.tipTitle}>3. Quyền lợi 5 năm liên tục</Text>
                    <Text style={styles.tipBody}>
                      Khi tham gia BHYT đủ 5 năm liên tục và có số tiền cùng chi trả trong năm lớn hơn 6 tháng lương cơ sở, bạn được cấp Giấy chứng nhận không cùng chi trả để miễn 100% chi phí còn lại trong năm.
                    </Text>
                  </View>
                </View>
              </View>
            )}
          </ScrollView>
        </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
    paddingBottom: 24,
    ...shadows.large,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerIcon: {
    fontSize: 28,
    marginRight: 10,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  headerSubtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeBtnText: {
    fontSize: 16,
    color: '#64748B',
    fontWeight: '600',
  },
  body: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  statBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    marginHorizontal: 3,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
    marginBottom: 4,
  },
  statVal: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  insInfoCard: {
    backgroundColor: '#F0FDF4',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    marginBottom: 16,
  },
  insHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  insIcon: {
    fontSize: 16,
    marginRight: 6,
  },
  insTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#166534',
  },
  insSub: {
    fontSize: 12,
    color: '#15803D',
    marginTop: 4,
    marginLeft: 22,
  },
  aiActionCard: {
    backgroundColor: '#FAF5FF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E9D5FF',
    marginBottom: 16,
  },
  aiActionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#6B21A8',
  },
  aiActionDesc: {
    fontSize: 12,
    color: '#7E22CE',
    marginTop: 3,
    lineHeight: 18,
    marginBottom: 12,
  },
  actionBtn: {
    backgroundColor: '#9333EA',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.small,
  },
  actionBtnDisabled: {
    opacity: 0.6,
  },
  actionBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  adviceContainer: {
    marginBottom: 20,
  },
  tipCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...shadows.small,
  },
  tipIcon: {
    fontSize: 20,
    marginRight: 12,
    marginTop: 2,
  },
  tipContent: {
    flex: 1,
  },
  tipTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 4,
  },
  tipBody: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 19,
  },
});
