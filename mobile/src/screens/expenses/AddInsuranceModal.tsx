import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
} from 'react-native';
import { useFamily } from '../../context/FamilyContext';
import { insuranceService } from '../../api/insurance.service';
import { Button } from '../../components/common/Button';
import { InputField } from '../../components/common/InputField';
import { colors, typography, spacing, borderRadius } from '../../theme';

interface AddInsuranceModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const AddInsuranceModal: React.FC<AddInsuranceModalProps> = ({
  visible,
  onClose,
  onSuccess,
}) => {
  const { activeMember } = useFamily();
  const [cardNumber, setCardNumber] = useState('');
  const [registeredHospital, setRegisteredHospital] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!activeMember?.memberId) {
      Alert.alert('Lỗi', 'Vui lòng chọn thành viên.');
      return;
    }
    if (!cardNumber.trim() || !registeredHospital.trim() || !expiryDate.trim()) {
      Alert.alert('Lỗi', 'Vui lòng điền Mã thẻ, Nơi ĐKKCB ban đầu và Hạn sử dụng.');
      return;
    }

    setLoading(true);
    try {
      await insuranceService.addOrUpdateInsurance({
        family_member_id: activeMember.memberId,
        card_number: cardNumber.trim().toUpperCase(),
        registered_hospital: registeredHospital.trim(),
        expiry_date: expiryDate.trim(),
      });

      Alert.alert('Thành công', 'Đã cập nhật thông tin thẻ BHYT!');
      setCardNumber('');
      setRegisteredHospital('');
      setExpiryDate('');
      onSuccess();
      onClose();
    } catch (e: any) {
      Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể lưu thông tin thẻ BHYT.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Cập nhật Thẻ BHYT</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.targetMemberText}>
            Thành viên: <Text style={styles.memberNameBold}>{activeMember?.displayName || 'Thành viên'}</Text>
          </Text>

          <ScrollView style={styles.content}>
            <InputField
              label="Mã số thẻ BHYT *"
              placeholder="VD: HS4010120015678"
              value={cardNumber}
              onChangeText={setCardNumber}
              autoCapitalize="characters"
            />

            <InputField
              label="Cơ sở KCB ban đầu *"
              placeholder="VD: Bệnh viện Quận 1"
              value={registeredHospital}
              onChangeText={setRegisteredHospital}
            />

            <InputField
              label="Hạn sử dụng (YYYY-MM-DD) *"
              placeholder="VD: 2027-12-31"
              value={expiryDate}
              onChangeText={setExpiryDate}
            />

            <Button
              title="Lưu thẻ BHYT"
              onPress={handleSubmit}
              loading={loading}
              style={styles.submitBtn}
            />
          </ScrollView>
        </View>
      </View>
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
    maxHeight: '85%',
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
    maxHeight: 400,
  },
  submitBtn: {
    marginTop: spacing.md,
    marginBottom: spacing.xl,
  },
});
