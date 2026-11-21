import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TouchableWithoutFeedback,
  ScrollView,
  Alert,
  Image,
} from 'react-native';
import { useFamily } from '../../context/FamilyContext';
import { insuranceService } from '../../api/insurance.service';
import { Button } from '../../components/common/Button';
import { InputField } from '../../components/common/InputField';
import { CalendarPicker } from '../../components/common/CalendarPicker';
import { InsuranceCardCameraModal } from '../../components/expenses/InsuranceCardCameraModal';
import { pickInsuranceCardFromGallery } from '../../utils/cameraHelper';
import { formatDateVN } from '../../utils/datetime';
import { confirmDialog } from '../../utils/confirmDialog';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';

import { AppIcon } from '../../components/common/AppIcon';
interface AddInsuranceModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: () => void;
  memberId?: string;
  memberName?: string;
  initialInsurance?: {
    card_number?: string;
    registered_hospital?: string;
    expiry_date?: string;
    card_image_url?: string;
  } | null;
  autoOpenCamera?: boolean;
}

export const AddInsuranceModal: React.FC<AddInsuranceModalProps> = ({
  visible,
  onClose,
  onSuccess,
  memberId,
  memberName,
  initialInsurance,
  autoOpenCamera = false,
}) => {
  const { activeMember } = useFamily();
  const [cardNumber, setCardNumber] = useState('');
  const [registeredHospital, setRegisteredHospital] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [cardImageUrl, setCardImageUrl] = useState('');
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [showDatePickerModal, setShowDatePickerModal] = useState(false);
  const [loading, setLoading] = useState(false);

  const targetMemberId = memberId || activeMember?.memberId;
  const targetMemberName = memberName || activeMember?.displayName || 'Thành viên';

  React.useEffect(() => {
    if (visible) {
      if (initialInsurance) {
        setCardNumber(initialInsurance.card_number || '');
        setRegisteredHospital(initialInsurance.registered_hospital || '');
        const rawExpiry = initialInsurance.expiry_date ? String(initialInsurance.expiry_date).split('T')[0] : '';
        setExpiryDate(rawExpiry);
        setCardImageUrl(initialInsurance.card_image_url || '');
      } else {
        setCardNumber('');
        setRegisteredHospital('');
        setExpiryDate('');
        setCardImageUrl('');
      }
      if (autoOpenCamera && (!initialInsurance || !initialInsurance.card_image_url)) {
        setShowCameraModal(true);
      }
    }
  }, [visible, initialInsurance, autoOpenCamera]);

  const handleTakePhoto = () => {
    setShowCameraModal(true);
  };

  const handlePickPhoto = async () => {
    try {
      const result = await pickInsuranceCardFromGallery();
      if (result?.uri) {
        setCardImageUrl(result.uri);
      }
    } catch (e) {
      console.warn('Lỗi khi chọn ảnh thẻ từ thư viện:', e);
    }
  };

  const handleRemovePhoto = () => {
    confirmDialog(
      'Xác nhận xóa ảnh',
      'Bạn có chắc chắn muốn xóa ảnh thẻ BHYT này không?',
      () => {
        setCardImageUrl('');
      },
      'Xóa ảnh',
      'Hủy'
    );
  };

  const handleSubmit = () => {
    if (!targetMemberId) {
      Alert.alert('Lỗi', 'Vui lòng chọn thành viên.');
      return;
    }
    if (!cardNumber.trim()) {
      Alert.alert('Lỗi', 'Vui lòng điền Mã số thẻ BHYT.');
      return;
    }

    confirmDialog(
      'Xác nhận cập nhật',
      'Bạn có chắc chắn muốn cập nhật thông tin thẻ BHYT này không?',
      () => {
        executeSubmit();
      },
      'Cập nhật',
      'Hủy'
    );
  };

  const executeSubmit = async () => {
    setLoading(true);
    try {
      const cleanImg = typeof cardImageUrl === 'string' && cardImageUrl.trim() ? cardImageUrl.trim() : null;
      await insuranceService.addOrUpdateInsurance({
        family_member_id: targetMemberId,
        card_number: cardNumber.trim().toUpperCase(),
        registered_hospital: registeredHospital.trim() ? registeredHospital.trim() : null,
        expiry_date: expiryDate.trim() ? expiryDate.trim() : null,
        card_image_url: cleanImg,
      });

      Alert.alert('Thành công', 'Đã cập nhật thông tin thẻ BHYT!');
      onSuccess();
      onClose();
    } catch (e: any) {
      Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể lưu thông tin thẻ BHYT.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableWithoutFeedback>
          <View style={styles.container}>
            <View style={styles.header}>
              <Text style={styles.headerTitle}>Thông tin BHYT</Text>
              <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                <AppIcon name="close" style={styles.closeText} standalone />
              </TouchableOpacity>
            </View>

            <Text style={styles.targetMemberText}>
              Thành viên: <Text style={styles.memberNameBold}>{targetMemberName}</Text>
            </Text>

            <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
              <InputField
                label="Mã số thẻ BHYT *"
                placeholder="VD: DN4797931828114"
                value={cardNumber}
                onChangeText={setCardNumber}
                autoCapitalize="characters"
              />

              <InputField
                label="Cơ sở KCB ban đầu"
                placeholder="VD: Bệnh viện Quận 1"
                value={registeredHospital}
                onChangeText={setRegisteredHospital}
              />

              {/* Hạn sử dụng thẻ BHYT - Tái sử dụng CalendarPicker như phần đặt lịch */}
              <View style={styles.dateFieldContainer}>
                <View style={styles.dateFieldHeader}>
                  <Text style={styles.dateFieldLabel}>Hạn sử dụng</Text>
                  {expiryDate ? (
                    <TouchableOpacity onPress={() => setExpiryDate('')} activeOpacity={0.7}>
                      <Text style={styles.clearDateText}>Bỏ chọn ngày</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
                <TouchableOpacity
                  style={styles.dateSelectorBtn}
                  onPress={() => setShowDatePickerModal(true)}
                  activeOpacity={0.7}
                >
                  <View style={styles.dateSelectorLeft}>
                    <Text
                      style={[
                        styles.dateSelectorText,
                        !expiryDate && styles.dateSelectorPlaceholder,
                      ]}
                    >
                      {expiryDate ? formatDateVN(expiryDate) : 'Chọn ngày hết hạn BHYT'}
                    </Text>
                  </View>
                  <View style={styles.dateSelectorRight}>
                    {expiryDate ? (
                      <View style={styles.isoTag}>
                        <Text style={styles.isoTagText}>{expiryDate}</Text>
                      </View>
                    ) : null}
                    <Text style={styles.chevronIcon}>›</Text>
                  </View>
                </TouchableOpacity>
              </View>

              {/* Phần thêm hình ảnh thẻ BHYT */}
              <View style={styles.imageSectionContainer}>
                <View style={styles.imageSectionHeader}>
                  <Text style={styles.imageSectionLabel}>
                    Hình ảnh thẻ BHYT
                  </Text>
                  {cardImageUrl ? (
                    <TouchableOpacity onPress={handleRemovePhoto}>
                      <Text style={styles.removeText}>Xóa ảnh</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                {cardImageUrl ? (
                  <View style={styles.previewCard}>
                    <Image
                      source={{ uri: cardImageUrl }}
                      style={styles.previewImage}
                      resizeMode="cover"
                    />
                    <View style={styles.previewActions}>
                      <TouchableOpacity
                        style={styles.actionBtnSmall}
                        onPress={handleTakePhoto}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.actionBtnSmallText}>Chụp lại</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.actionBtnSmall}
                        onPress={handlePickPhoto}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.actionBtnSmallText}>Đổi ảnh khác</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.actionBtnSmall}
                        onPress={handleRemovePhoto}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.actionBtnSmallText, { color: colors.error || '#EF4444' }]}>
                          Xóa ảnh
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <View style={styles.emptyUploadBox}>
                    <Text style={styles.emptyTitle}>Lưu mặt trước thẻ</Text>
                    <View style={styles.buttonGroup}>
                      <TouchableOpacity
                        style={styles.uploadBtn}
                        onPress={handleTakePhoto}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.uploadBtnText}><AppIcon name="camera-outline" /> Chụp theo khung</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.uploadBtn, styles.uploadBtnSecondary]}
                        onPress={handlePickPhoto}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.uploadBtnText, styles.uploadBtnSecondaryText]}>
                          Chọn từ máy
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>

              <Button
                title="Lưu thẻ BHYT"
                onPress={handleSubmit}
                loading={loading}
                style={styles.submitBtn}
              />
            </ScrollView>
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>

      {/* Modal Chọn Hạn sử dụng BHYT bằng CalendarPicker */}
      <Modal
        visible={showDatePickerModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDatePickerModal(false)}
      >
        <TouchableOpacity
          style={styles.calendarModalOverlay}
          activeOpacity={1}
          onPress={() => setShowDatePickerModal(false)}
        >
          <TouchableWithoutFeedback>
            <View style={styles.calendarModalCard}>
              <View style={styles.calendarModalHeader}>
                <View>
                  <Text style={styles.calendarModalTitle}><AppIcon name="calendar-month-outline" /> Chọn hạn sử dụng thẻ BHYT</Text>
                  <Text style={styles.calendarModalSub}>Chạm để chọn ngày hoặc chuyển tháng/năm</Text>
                </View>
                <TouchableOpacity
                  onPress={() => setShowDatePickerModal(false)}
                  style={styles.calendarCloseBtn}
                >
                  <AppIcon name="close" style={styles.calendarCloseText} standalone />
                </TouchableOpacity>
              </View>

              <CalendarPicker
                value={expiryDate || new Date().toISOString().split('T')[0]}
                locale="vi"
                onDateChange={(selectedDateStr) => {
                  setExpiryDate(selectedDateStr);
                  setShowDatePickerModal(false);
                }}
              />

              {/* Gợi ý thời hạn thẻ BHYT nhanh */}
              <View style={styles.quickDateRow}>
                <Text style={styles.quickDateLabel}>Gợi ý nhanh:</Text>
                <TouchableOpacity
                  style={styles.quickDateChip}
                  onPress={() => {
                    const now = new Date();
                    const endOfYear = `${now.getFullYear()}-12-31`;
                    setExpiryDate(endOfYear);
                    setShowDatePickerModal(false);
                  }}
                >
                  <Text style={styles.quickDateChipText}>31/12 năm nay</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.quickDateChip}
                  onPress={() => {
                    const now = new Date();
                    const nextYear = `${now.getFullYear() + 1}-12-31`;
                    setExpiryDate(nextYear);
                    setShowDatePickerModal(false);
                  }}
                >
                  <Text style={styles.quickDateChipText}>+1 năm</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.quickDateChip}
                  onPress={() => {
                    const now = new Date();
                    const fiveYears = `${now.getFullYear() + 5}-12-31`;
                    setExpiryDate(fiveYears);
                    setShowDatePickerModal(false);
                  }}
                >
                  <Text style={styles.quickDateChipText}>+5 năm</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      {/* Modal Chụp thẻ BHYT theo khung tỉ lệ chuẩn 100:65 mm */}
      <InsuranceCardCameraModal
        visible={showCameraModal}
        onClose={() => setShowCameraModal(false)}
        onCapture={(result) => {
          setCardImageUrl(result.uri);
          setShowCameraModal(false);
        }}
      />
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
  },
  container: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    maxHeight: '88%',
    padding: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  closeBtn: {
    padding: spacing.xs,
  },
  closeText: {
    fontSize: 20,
    color: colors.textSecondary,
  },
  targetMemberText: {
    ...typography.bodyRegular,
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },
  memberNameBold: {
    ...typography.bodyBold,
    color: colors.primary,
  },
  content: {
    maxHeight: 520,
  },
  dateFieldContainer: {
    marginBottom: spacing.md,
  },
  dateFieldHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  dateFieldLabel: {
    ...typography.caption,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  optionalTag: {
    fontSize: 12,
    fontWeight: '400',
    color: colors.textSecondary,
  },
  clearDateText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.error || '#EF4444',
  },
  requiredStar: {
    color: colors.error || '#EF4444',
  },
  dateSelectorBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceSecondary || '#F8FAFC',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  dateSelectorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  dateSelectorText: {
    fontSize: 14,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  dateSelectorPlaceholder: {
    color: colors.textMuted,
    fontWeight: '400',
  },
  dateSelectorRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  isoTag: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: borderRadius.sm,
  },
  isoTagText: {
    fontSize: 11,
    color: colors.primaryDark,
    fontWeight: '600',
  },
  chevronIcon: {
    fontSize: 18,
    color: colors.textSecondary,
  },
  imageSectionContainer: {
    marginTop: spacing.xs,
    marginBottom: spacing.md,
  },
  imageSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  imageSectionLabel: {
    ...typography.caption,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  removeText: {
    fontSize: 12,
    color: colors.error || '#EF4444',
    fontWeight: '600',
  },
  previewCard: {
    borderRadius: borderRadius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary || '#F8FAFC',
  },
  previewImage: {
    width: '100%',
    height: 160,
    backgroundColor: '#0F172A',
  },
  previewActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: spacing.xs + 2,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  actionBtnSmall: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  actionBtnSmallText: {
    fontSize: 12,
    color: colors.primary,
    fontWeight: '600',
  },
  emptyUploadBox: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.primary + '55',
    backgroundColor: colors.primaryLight + '25',
    borderRadius: borderRadius.md,
    padding: spacing.md,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 2,
  },
  buttonGroup: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  uploadBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: borderRadius.md,
  },
  uploadBtnText: {
    color: colors.textInverted,
    fontSize: 12,
    fontWeight: '600',
  },
  uploadBtnSecondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  uploadBtnSecondaryText: {
    color: colors.primary,
  },
  submitBtn: {
    marginTop: spacing.md,
    marginBottom: spacing.xl,
  },
  // Calendar Modal Styles
  calendarModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.md,
  },
  calendarModalCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    width: '100%',
    maxWidth: 360,
    padding: spacing.md,
    ...shadows.medium,
  },
  calendarModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    paddingBottom: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  calendarModalTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  calendarModalSub: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  calendarCloseBtn: {
    padding: spacing.xs,
  },
  calendarCloseText: {
    fontSize: 16,
    color: colors.textSecondary,
    fontWeight: '700',
  },
  quickDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.sm,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    flexWrap: 'wrap',
  },
  quickDateLabel: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  quickDateChip: {
    backgroundColor: colors.surfaceSecondary || '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  quickDateChipText: {
    fontSize: 11,
    color: colors.textPrimary,
    fontWeight: '600',
  },
});
