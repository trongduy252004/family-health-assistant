import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  TouchableWithoutFeedback,
  Image,
  Alert,
} from 'react-native';
import { HealthInsurance } from '../../types';
import { insuranceService } from '../../api/insurance.service';
import { AddInsuranceModal } from '../../screens/expenses/AddInsuranceModal';
import { confirmDialog } from '../../utils/confirmDialog';
import { formatDateVN } from '../../utils/datetime';
import { useThemeMode } from '../../context/ThemeContext';
import { useSeniorMode } from '../../context/SeniorModeContext';
import { colors, typography, spacing, borderRadius } from '../../theme';

import { AppIcon } from './AppIcon';
export interface InsuranceCardViewProps {
  memberId?: string;
  memberName?: string;
  insurance: HealthInsurance | null;
  onRefresh?: () => void | Promise<void>;
  sectionTitle?: string;
}

class SafeInsuranceErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(err: any) { console.warn('Lỗi InsuranceCardView:', err); }
  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

const InsuranceCardViewInner: React.FC<InsuranceCardViewProps> = ({
  memberId,
  memberName,
  insurance,
  onRefresh,
  sectionTitle = 'THÔNG TIN BẢO HIỂM Y TẾ (BHYT)',
}) => {
  const { isDarkMode, colors: themeColors } = useThemeMode();
  const { scaleFont } = useSeniorMode();
  const [showAddModal, setShowAddModal] = useState(false);
  const [showImageModal, setShowImageModal] = useState(false);

  // Tính số ngày còn lại đến hạn
  const expiryStatus = React.useMemo(() => {
    if (!insurance?.expiry_date) return null;
    const exp = new Date(insurance.expiry_date);
    if (isNaN(exp.getTime())) return null;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const expDay = new Date(exp.getFullYear(), exp.getMonth(), exp.getDate());
    const diffDays = Math.round((expDay.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return { label: 'Đã hết hạn', isDanger: true };
    }
    if (diffDays <= 7) {
      return { label: `Còn ${diffDays} ngày`, isWarning: true };
    }
    return null;
  }, [insurance?.expiry_date]);

  const handleDeletePhoto = () => {
    if (!insurance || !memberId) return;
    confirmDialog(
      'Xác nhận xóa ảnh',
      'Bạn có chắc chắn muốn xóa ảnh thẻ BHYT này không?',
      async () => {
        try {
          await insuranceService.addOrUpdateInsurance({
            family_member_id: memberId,
            card_number: insurance.card_number,
            registered_hospital: insurance.registered_hospital,
            expiry_date: insurance.expiry_date,
            card_image_url: null,
          });
          setShowImageModal(false);
          if (onRefresh) await onRefresh();
          Alert.alert('Thành công', 'Đã xóa ảnh thẻ BHYT!');
        } catch (e: any) {
          Alert.alert('Lỗi', 'Không thể xóa ảnh thẻ BHYT.');
        }
      },
      'Xóa ảnh',
      'Hủy'
    );
  };

  const dynCard = isDarkMode
    ? {
        backgroundColor: '#064E3B22',
        borderColor: '#05966955',
      }
    : undefined;
  const dynTitle = isDarkMode ? { color: '#6EE7B7' } : undefined;
  const dynText = isDarkMode ? { color: '#D1FAE5' } : undefined;
  const dynBold = isDarkMode ? { color: '#FFFFFF' } : undefined;

  return (
    <View style={styles.container}>
      {sectionTitle ? (
        <View style={styles.sectionHeaderContainer}>
          <Text style={[styles.sectionHeaderLabel, { fontSize: scaleFont(12) }]}>
            {sectionTitle}
          </Text>
        </View>
      ) : null}

      <View style={[styles.insuranceCard, dynCard]}>
        <View style={styles.insuranceCardHeader}>
          <View style={styles.insuranceCardTitleGroup}>
            <AppIcon name="shield-check-outline" style={styles.shieldIcon} standalone />
            <Text
              style={[
                styles.insuranceCardTitle,
                dynTitle,
                { fontSize: scaleFont(14.5) },
              ]}
            >
              {insurance?.card_number ? `BHYT · ${insurance.card_number}` : 'BHYT · Chưa cập nhật'}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.editBtn}
            onPress={() => setShowAddModal(true)}
            activeOpacity={0.7}
          >
            <Text style={[styles.editInsuranceIcon, { fontSize: scaleFont(12) }]}>
              <AppIcon name="pencil-outline" /> Cập nhật
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.insuranceBodyContent}>
          <Text style={[styles.insuranceDetailText, dynText, { fontSize: scaleFont(13) }]}>
            Nơi đăng ký KCB:{' '}
            <Text style={[styles.insuranceDetailBold, dynBold]}>
              {insurance?.registered_hospital || 'Chưa cập nhật'}
            </Text>
          </Text>

          <View style={styles.expiryRow}>
            <Text style={[styles.insuranceDetailText, dynText, { fontSize: scaleFont(13) }]}>
              Hạn sử dụng:{' '}
              <Text style={[styles.insuranceDetailBold, dynBold]}>
                {insurance?.expiry_date ? formatDateVN(insurance.expiry_date) : 'Chưa cập nhật'}
              </Text>
            </Text>
            {expiryStatus ? (
              <View
                style={[
                  styles.statusTag,
                  expiryStatus.isDanger ? styles.statusDanger : styles.statusWarning,
                ]}
              >
                <Text
                  style={[
                    styles.statusTagText,
                    expiryStatus.isDanger ? styles.statusDangerText : styles.statusWarningText,
                  ]}
                >
                  {expiryStatus.label}
                </Text>
              </View>
            ) : null}
          </View>

          <TouchableOpacity
            style={styles.cardImageLinkContainer}
            onPress={() => {
              if (insurance?.card_image_url) {
                setShowImageModal(true);
              } else {
                setShowAddModal(true);
              }
            }}
            activeOpacity={0.7}
          >
            <Text style={[styles.cardImageLinkText, { fontSize: scaleFont(13) }]}>
              {insurance?.card_image_url ? <><AppIcon name="camera-outline" />{" Xem ảnh thẻ BHYT"}</> : '+ Thêm ảnh thẻ BHYT'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Modal Cập nhật / Thêm Thẻ BHYT */}
      <AddInsuranceModal
        visible={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSuccess={() => {
          if (onRefresh) onRefresh();
        }}
        memberId={memberId}
        memberName={memberName}
        initialInsurance={insurance}
      />

      {/* Modal xem Ảnh thẻ BHYT */}
      <Modal
        visible={showImageModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowImageModal(false)}
      >
        <TouchableOpacity
          style={styles.imageModalOverlay}
          activeOpacity={1}
          onPress={() => setShowImageModal(false)}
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
              <View style={styles.modalButtonsRow}>
                {insurance?.card_image_url ? (
                  <TouchableOpacity
                    style={[styles.modalActionBtn, styles.deleteBtn]}
                    onPress={handleDeletePhoto}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.deleteBtnText}><AppIcon name="trash-can-outline" /> Xóa ảnh</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  style={[styles.modalActionBtn, styles.closeBtn]}
                  onPress={() => setShowImageModal(false)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.closeBtnText}>Đóng</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

export const InsuranceCardView: React.FC<InsuranceCardViewProps> = (props) => (
  <SafeInsuranceErrorBoundary>
    <InsuranceCardViewInner {...props} />
  </SafeInsuranceErrorBoundary>
);

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.xs,
  },
  sectionHeaderContainer: {
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  sectionHeaderLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  insuranceCard: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  insuranceCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  insuranceCardTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  shieldIcon: {
    fontSize: 16,
  },
  insuranceCardTitle: {
    ...typography.bodyBold,
    color: '#065F46',
  },
  editBtn: {
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: borderRadius.sm,
    backgroundColor: 'rgba(5, 150, 105, 0.1)',
  },
  editInsuranceIcon: {
    ...typography.caption,
    color: '#047857',
    fontWeight: '700',
  },
  insuranceBodyContent: {
    gap: 4,
  },
  expiryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  insuranceDetailText: {
    ...typography.bodyRegular,
    color: '#065F46',
  },
  insuranceDetailBold: {
    fontWeight: '700',
    color: '#064E3B',
  },
  statusTag: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: borderRadius.sm,
  },
  statusTagText: {
    fontSize: 11,
    fontWeight: '700',
  },
  statusDanger: {
    backgroundColor: '#FEE2E2',
  },
  statusDangerText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#DC2626',
  },
  statusWarning: {
    backgroundColor: '#FEF3C7',
  },
  statusWarningText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#D97706',
  },
  cardImageLinkContainer: {
    marginTop: 6,
    paddingVertical: 2,
  },
  cardImageLinkText: {
    fontSize: 13,
    color: '#059669',
    fontWeight: '700',
  },
  // Modal xem ảnh thẻ
  imageModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.md,
  },
  imageModalCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    width: '100%',
    maxWidth: 380,
    padding: spacing.md,
    alignItems: 'center',
  },
  imageModalTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  fullCardImage: {
    width: '100%',
    height: 220,
    borderRadius: borderRadius.md,
    backgroundColor: '#0F172A',
  },
  noCardImageText: {
    ...typography.bodyRegular,
    color: colors.textSecondary,
    marginVertical: spacing.lg,
  },
  modalButtonsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: spacing.md,
    width: '100%',
  },
  modalActionBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtn: {
    backgroundColor: '#FEE2E2',
  },
  deleteBtnText: {
    color: '#DC2626',
    fontWeight: '700',
    fontSize: 13,
  },
  closeBtn: {
    backgroundColor: colors.surfaceSecondary || '#F1F5F9',
  },
  closeBtnText: {
    color: colors.textPrimary,
    fontWeight: '600',
    fontSize: 13,
  },
});

