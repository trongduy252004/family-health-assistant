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
import { vitalsService } from '../../api/vitals.service';
import { GlucoseState } from '../../types';
import { Button } from '../../components/common/Button';
import { InputField } from '../../components/common/InputField';
import { colors, typography, spacing, borderRadius } from '../../theme';

interface AddVitalModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const AddVitalModal: React.FC<AddVitalModalProps> = ({ visible, onClose, onSuccess }) => {
  const { activeMember } = useFamily();
  const [systolicBp, setSystolicBp] = useState('');
  const [diastolicBp, setDiastolicBp] = useState('');
  const [bloodGlucose, setBloodGlucose] = useState('');
  const [glucoseState, setGlucoseState] = useState<GlucoseState>('fasting');
  const [heartRate, setHeartRate] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!activeMember?.memberId) {
      Alert.alert('Lỗi', 'Vui lòng chọn thành viên cần đo sinh hiệu.');
      return;
    }

    if (!systolicBp && !bloodGlucose && !heartRate && !height && !weight) {
      Alert.alert('Lỗi', 'Vui lòng nhập ít nhất một chỉ số sinh hiệu (Huyết áp, Đường huyết, Nhịp tim hoặc Thể trạng).');
      return;
    }

    setLoading(true);
    try {
      await vitalsService.addVitalSign({
        familyMemberId: activeMember.memberId,
        systolicBp: systolicBp ? Number(systolicBp) : undefined,
        diastolicBp: diastolicBp ? Number(diastolicBp) : undefined,
        bloodGlucose: bloodGlucose ? Number(bloodGlucose) : undefined,
        glucoseState: bloodGlucose ? glucoseState : undefined,
        heartRate: heartRate ? Number(heartRate) : undefined,
        height: height ? Number(height) : undefined,
        weight: weight ? Number(weight) : undefined,
        notes: notes.trim() || undefined,
      });

      Alert.alert('Thành công', 'Đã ghi nhận chỉ số sinh hiệu!');
      // Reset form
      setSystolicBp('');
      setDiastolicBp('');
      setBloodGlucose('');
      setHeartRate('');
      setHeight('');
      setWeight('');
      setNotes('');
      onSuccess();
      onClose();
    } catch (e: any) {
      Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể lưu chỉ số sinh hiệu.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Ghi nhận Chỉ số Sinh hiệu</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.targetMemberText}>
            Đang ghi cho: <Text style={styles.memberNameBold}>{activeMember?.displayName || 'Thành viên'}</Text>
          </Text>

          <ScrollView style={styles.content}>
            {/* Nhóm Huyết áp */}
            <Text style={styles.sectionHeader}>🫀 Huyết áp (mmHg)</Text>
            <View style={styles.row}>
              <InputField
                label="Tâm thu (Max)"
                placeholder="VD: 120"
                keyboardType="numeric"
                value={systolicBp}
                onChangeText={setSystolicBp}
                containerStyle={styles.halfInput}
              />
              <InputField
                label="Tâm trương (Min)"
                placeholder="VD: 80"
                keyboardType="numeric"
                value={diastolicBp}
                onChangeText={setDiastolicBp}
                containerStyle={styles.halfInput}
              />
            </View>

            {/* Nhóm Đường huyết */}
            <Text style={styles.sectionHeader}>🩸 Đường huyết (mg/dL)</Text>
            <InputField
              label="Chỉ số đường huyết"
              placeholder="VD: 110"
              keyboardType="numeric"
              value={bloodGlucose}
              onChangeText={setBloodGlucose}
            />
            {bloodGlucose ? (
              <View style={styles.stateSelector}>
                <Text style={styles.selectorLabel}>Thời điểm đo:</Text>
                <View style={styles.pillsRow}>
                  <TouchableOpacity
                    style={[styles.pill, glucoseState === 'fasting' && styles.pillActive]}
                    onPress={() => setGlucoseState('fasting')}
                  >
                    <Text style={[styles.pillText, glucoseState === 'fasting' && styles.pillTextActive]}>
                      Lúc đói
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.pill, glucoseState === 'after_meal' && styles.pillActive]}
                    onPress={() => setGlucoseState('after_meal')}
                  >
                    <Text style={[styles.pillText, glucoseState === 'after_meal' && styles.pillTextActive]}>
                      Sau ăn (2h)
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.pill, glucoseState === 'random' && styles.pillActive]}
                    onPress={() => setGlucoseState('random')}
                  >
                    <Text style={[styles.pillText, glucoseState === 'random' && styles.pillTextActive]}>
                      Bất kỳ
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : null}

            {/* Nhóm Nhịp tim */}
            <Text style={styles.sectionHeader}>💓 Nhịp tim (nhịp/phút)</Text>
            <InputField
              label="Tần số nhịp tim"
              placeholder="VD: 75"
              keyboardType="numeric"
              value={heartRate}
              onChangeText={setHeartRate}
            />

            {/* Nhóm Chiều cao & Cân nặng (Tự động tính BMI) */}
            <Text style={styles.sectionHeader}>📏 Thể trạng (Chiều cao & Cân nặng)</Text>
            <View style={styles.row}>
              <InputField
                label="Chiều cao (cm)"
                placeholder="VD: 170"
                keyboardType="numeric"
                value={height}
                onChangeText={setHeight}
                containerStyle={styles.halfInput}
              />
              <InputField
                label="Cân nặng (kg)"
                placeholder="VD: 65"
                keyboardType="numeric"
                value={weight}
                onChangeText={setWeight}
                containerStyle={styles.halfInput}
              />
            </View>

            <InputField
              label="Ghi chú thêm"
              placeholder="VD: Đo sau khi tập thể dục nhẹ"
              value={notes}
              onChangeText={setNotes}
            />

            <Button
              title="Lưu chỉ số"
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
    maxHeight: '90%',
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
    maxHeight: 500,
  },
  sectionHeader: {
    ...typography.h3,
    color: colors.textPrimary,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  halfInput: {
    width: '48%',
  },
  stateSelector: {
    marginBottom: spacing.md,
  },
  selectorLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  pillsRow: {
    flexDirection: 'row',
  },
  pill: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: colors.border,
    marginRight: spacing.xs,
    backgroundColor: colors.surfaceSecondary,
  },
  pillActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  pillText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  pillTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  submitBtn: {
    marginTop: spacing.md,
    marginBottom: spacing.xl,
  },
});
