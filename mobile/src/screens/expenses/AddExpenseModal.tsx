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
import { expensesService } from '../../api/expenses.service';
import { Button } from '../../components/common/Button';
import { InputField } from '../../components/common/InputField';
import { colors, typography, spacing, borderRadius } from '../../theme';

interface AddExpenseModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const AddExpenseModal: React.FC<AddExpenseModalProps> = ({
  visible,
  onClose,
  onSuccess,
}) => {
  const { activeMember } = useFamily();
  const [consultationFee, setConsultationFee] = useState('');
  const [labTestFee, setLabTestFee] = useState('');
  const [medicineFee, setMedicineFee] = useState('');
  const [insuranceCovered, setInsuranceCovered] = useState('');
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().split('T')[0]);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!activeMember?.memberId) {
      Alert.alert('Lỗi', 'Vui lòng chọn thành viên.');
      return;
    }

    const cFee = consultationFee ? Number(consultationFee) : 0;
    const lFee = labTestFee ? Number(labTestFee) : 0;
    const mFee = medicineFee ? Number(medicineFee) : 0;
    const iCovered = insuranceCovered ? Number(insuranceCovered) : 0;

    if (cFee === 0 && lFee === 0 && mFee === 0) {
      Alert.alert('Lỗi', 'Vui lòng nhập ít nhất một khoản chi phí (Tài khoản khám, XN, hoặc Thuốc).');
      return;
    }

    setLoading(true);
    try {
      await expensesService.createExpense({
        family_member_id: activeMember.memberId,
        consultation_fee: cFee,
        lab_test_fee: lFee,
        medicine_fee: mFee,
        insurance_covered: iCovered,
        expense_date: expenseDate,
      });

      Alert.alert('Thành công', 'Đã lưu khoản chi phí y tế!');
      setConsultationFee('');
      setLabTestFee('');
      setMedicineFee('');
      setInsuranceCovered('');
      onSuccess();
      onClose();
    } catch (e: any) {
      Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể ghi nhận chi phí.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Ghi nhận Chi phí Y tế</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.targetMemberText}>
            Thành viên: <Text style={styles.memberNameBold}>{activeMember?.displayName || 'Thành viên'}</Text>
          </Text>

          <ScrollView style={styles.content}>
            <InputField
              label="Tiền khám bệnh (VNĐ)"
              placeholder="VD: 150000"
              keyboardType="numeric"
              value={consultationFee}
              onChangeText={setConsultationFee}
            />

            <InputField
              label="Tiền xét nghiệm & Cận lâm sàng (VNĐ)"
              placeholder="VD: 350000"
              keyboardType="numeric"
              value={labTestFee}
              onChangeText={setLabTestFee}
            />

            <InputField
              label="Tiền mua thuốc (VNĐ)"
              placeholder="VD: 200000"
              keyboardType="numeric"
              value={medicineFee}
              onChangeText={setMedicineFee}
            />

            <InputField
              label="BHYT Chi trả / Giảm trừ (VNĐ)"
              placeholder="VD: 100000"
              keyboardType="numeric"
              value={insuranceCovered}
              onChangeText={setInsuranceCovered}
            />

            <InputField
              label="Ngày phát sinh (YYYY-MM-DD)"
              placeholder="VD: 2026-09-10"
              value={expenseDate}
              onChangeText={setExpenseDate}
            />

            <Button
              title="Lưu chi phí"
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
    maxHeight: 450,
  },
  submitBtn: {
    marginTop: spacing.md,
    marginBottom: spacing.xl,
  },
});
