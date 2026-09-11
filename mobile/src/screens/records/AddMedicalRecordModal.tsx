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
import { recordsService } from '../../api/records.service';
import { RecordType, MedicationItem, OCRResultData } from '../../types';
import { Button } from '../../components/common/Button';
import { InputField } from '../../components/common/InputField';
import { colors, typography, spacing, borderRadius } from '../../theme';

interface AddMedicalRecordModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: () => void;
  initialData?: OCRResultData | null;
}

export const AddMedicalRecordModal: React.FC<AddMedicalRecordModalProps> = ({
  visible,
  onClose,
  onSuccess,
  initialData,
}) => {
  const { activeMember } = useFamily();
  const [medicalFacility, setMedicalFacility] = useState('');
  const [recordType, setRecordType] = useState<RecordType>('new_exam');
  const [reasonForVisit, setReasonForVisit] = useState('');
  const [preliminaryDiagnosis, setPreliminaryDiagnosis] = useState('');
  const [doctorConclusion, setDoctorConclusion] = useState('');
  const [examinationDate, setExaminationDate] = useState(new Date().toISOString().split('T')[0]);

  // Đơn thuốc kèm theo
  const [medName, setMedName] = useState('');
  const [medDosage, setMedDosage] = useState('');
  const [medFrequency, setMedFrequency] = useState('2 lần/ngày');
  const [medInstructions, setMedInstructions] = useState<'before_meal' | 'after_meal' | 'with_meal'>('after_meal');
  const [medications, setMedications] = useState<MedicationItem[]>([]);
  const [loading, setLoading] = useState(false);

  // Auto-populate when OCR data is provided
  React.useEffect(() => {
    if (initialData) {
      if (initialData.medicalFacility) setMedicalFacility(initialData.medicalFacility);
      if (initialData.reasonForVisit) setReasonForVisit(initialData.reasonForVisit);
      if (initialData.preliminaryDiagnosis) setPreliminaryDiagnosis(initialData.preliminaryDiagnosis);
      if (initialData.doctorConclusion) setDoctorConclusion(initialData.doctorConclusion);
      if (initialData.examinationDate) setExaminationDate(initialData.examinationDate);
      if (initialData.medications && initialData.medications.length > 0) {
        setMedications(initialData.medications);
      }
    }
  }, [initialData]);

  const handleAddMedication = () => {
    if (!medName.trim() || !medDosage.trim()) {
      Alert.alert('Lỗi', 'Vui lòng nhập tên thuốc và liều lượng.');
      return;
    }
    const newMed: MedicationItem = {
      name: medName.trim(),
      dosage: medDosage.trim(),
      frequency: medFrequency,
      timing: { morning: true, noon: false, evening: true },
      instructions: medInstructions,
      startDate: examinationDate,
    };
    setMedications([...medications, newMed]);
    setMedName('');
    setMedDosage('');
  };

  const handleRemoveMedication = (index: number) => {
    const next = [...medications];
    next.splice(index, 1);
    setMedications(next);
  };

  const handleSubmit = async () => {
    if (!activeMember?.memberId) {
      Alert.alert('Lỗi', 'Vui lòng chọn thành viên.');
      return;
    }
    if (!medicalFacility.trim() || !reasonForVisit.trim()) {
      Alert.alert('Lỗi', 'Vui lòng điền Nơi khám bệnh và Lý do khám.');
      return;
    }

    setLoading(true);
    try {
      await recordsService.createMedicalRecord({
        familyMemberId: activeMember.memberId,
        medicalFacility: medicalFacility.trim(),
        recordType,
        reasonForVisit: reasonForVisit.trim(),
        preliminaryDiagnosis: preliminaryDiagnosis.trim() || undefined,
        doctorConclusion: doctorConclusion.trim() || undefined,
        examinationDate,
        prescription: medications.length > 0
          ? {
              prescriptionName: `Đơn thuốc ngày ${examinationDate}`,
              medications,
            }
          : undefined,
      });

      Alert.alert('Thành công', 'Đã lưu hồ sơ khám bệnh!');
      setMedicalFacility('');
      setReasonForVisit('');
      setPreliminaryDiagnosis('');
      setDoctorConclusion('');
      setMedications([]);
      onSuccess();
      onClose();
    } catch (e: any) {
      Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể tạo hồ sơ khám bệnh.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Tạo Hồ sơ Khám bệnh</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.targetMemberText}>
            Hồ sơ cho: <Text style={styles.memberNameBold}>{activeMember?.displayName || 'Thành viên'}</Text>
          </Text>

          <ScrollView style={styles.content}>
            {initialData ? (
              <View style={styles.ocrNoticeBanner}>
                <Text style={styles.ocrNoticeTitle}>📸 Dữ liệu đã tự động điền từ AI OCR</Text>
                <Text style={styles.ocrNoticeSub}>
                  Các trường bên dưới đã được AI trích xuất từ ảnh chụp. Bạn vui lòng xem lại, chỉnh sửa nếu cần và bấm "Xác nhận & Lưu" bên dưới.
                </Text>
              </View>
            ) : null}

            <InputField
              label="Cơ sở y tế / Bệnh viện *"
              placeholder="VD: Bệnh viện Chợ Rẫy"
              value={medicalFacility}
              onChangeText={setMedicalFacility}
            />

            <View style={styles.selectorContainer}>
              <Text style={styles.label}>Loại khám *</Text>
              <View style={styles.pillsRow}>
                <TouchableOpacity
                  style={[styles.pill, recordType === 'new_exam' && styles.pillActive]}
                  onPress={() => setRecordType('new_exam')}
                >
                  <Text style={[styles.pillText, recordType === 'new_exam' && styles.pillTextActive]}>Khám mới</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.pill, recordType === 're_exam' && styles.pillActive]}
                  onPress={() => setRecordType('re_exam')}
                >
                  <Text style={[styles.pillText, recordType === 're_exam' && styles.pillTextActive]}>Tái khám</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.pill, recordType === 'vaccination' && styles.pillActive]}
                  onPress={() => setRecordType('vaccination')}
                >
                  <Text style={[styles.pillText, recordType === 'vaccination' && styles.pillTextActive]}>Tiêm chủng</Text>
                </TouchableOpacity>
              </View>
            </View>

            <InputField
              label="Ngày khám (YYYY-MM-DD) *"
              placeholder="VD: 2026-09-10"
              value={examinationDate}
              onChangeText={setExaminationDate}
            />

            <InputField
              label="Lý do khám / Triệu chứng *"
              placeholder="VD: Đau đầu, sốt nhẹ kéo dài 2 ngày"
              value={reasonForVisit}
              onChangeText={setReasonForVisit}
            />

            <InputField
              label="Chẩn đoán sơ bộ"
              placeholder="VD: Viêm họng cấp"
              value={preliminaryDiagnosis}
              onChangeText={setPreliminaryDiagnosis}
            />

            <InputField
              label="Kết luận của bác sĩ"
              placeholder="VD: Nghỉ ngơi 3 ngày, uống nhiều nước"
              value={doctorConclusion}
              onChangeText={setDoctorConclusion}
            />

            {/* Phần Đơn thuốc đi kèm */}
            <View style={styles.prescriptionSection}>
              <Text style={styles.sectionHeader}>💊 Đơn thuốc đính kèm</Text>

              {medications.map((med, index) => (
                <View key={index} style={styles.medCard}>
                  <View style={styles.medMeta}>
                    <Text style={styles.medTitle}>{med.name}</Text>
                    <Text style={styles.medSub}>
                      {med.dosage} • {med.frequency} ({med.instructions === 'after_meal' ? 'Sau ăn' : 'Trước ăn'})
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => handleRemoveMedication(index)}>
                    <Text style={styles.removeText}>Xóa</Text>
                  </TouchableOpacity>
                </View>
              ))}

              <View style={styles.addMedForm}>
                <InputField
                  label="Tên thuốc"
                  placeholder="VD: Paracetamol 500mg"
                  value={medName}
                  onChangeText={setMedName}
                />
                <InputField
                  label="Liều lượng"
                  placeholder="VD: 1 viên/lần"
                  value={medDosage}
                  onChangeText={setMedDosage}
                />
                <Button
                  title="+ Thêm thuốc vào đơn"
                  onPress={handleAddMedication}
                  variant="outline"
                  size="sm"
                />
              </View>
            </View>

            <Button
              title="Lưu Hồ sơ Khám bệnh"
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
    maxHeight: '92%',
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
  selectorContainer: {
    marginBottom: spacing.md,
  },
  label: {
    ...typography.bodyBold,
    color: colors.textPrimary,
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
  prescriptionSection: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  sectionHeader: {
    ...typography.h3,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  medCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.background,
    padding: spacing.sm,
    borderRadius: borderRadius.md,
    marginBottom: spacing.xs,
  },
  medMeta: {
    flex: 1,
  },
  medTitle: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  medSub: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  removeText: {
    ...typography.caption,
    color: colors.error,
    fontWeight: '600',
  },
  addMedForm: {
    backgroundColor: colors.surfaceSecondary,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginTop: spacing.sm,
  },
  submitBtn: {
    marginTop: spacing.lg,
    marginBottom: spacing.xl,
  },
  ocrNoticeBanner: {
    backgroundColor: colors.primaryLight,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.primary + '40',
    marginBottom: spacing.md,
  },
  ocrNoticeTitle: {
    ...typography.bodyBold,
    color: colors.primaryDark,
    marginBottom: 4,
  },
  ocrNoticeSub: {
    ...typography.caption,
    color: colors.textSecondary,
    lineHeight: 18,
  },
});
