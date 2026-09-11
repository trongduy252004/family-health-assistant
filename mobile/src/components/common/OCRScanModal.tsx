import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import { Button } from './Button';
import { aiService } from '../../api/ai.service';
import { OCRResultData } from '../../types';

interface OCRScanModalProps {
  visible: boolean;
  onClose: () => void;
  onApplyData: (data: OCRResultData) => void;
}

export const OCRScanModal: React.FC<OCRScanModalProps> = ({
  visible,
  onClose,
  onApplyData,
}) => {
  const [loading, setLoading] = useState(false);
  const [scanResult, setScanResult] = useState<OCRResultData | null>(null);

  const handleSimulatedScan = async (sampleType: 'prescription' | 'lab_report' | 'exam_book') => {
    setLoading(true);
    setScanResult(null);
    try {
      // Send request to AI OCR backend
      const result = await aiService.ocrScanDocument({
        documentType: sampleType,
        imageBase64: 'simulated_ocr_base64_data',
      });
      setScanResult(result);
    } catch (err: any) {
      Alert.alert('Lỗi AI OCR', err?.response?.data?.message || err.message || 'Không thể trích xuất dữ liệu từ hình ảnh');
    } finally {
      setLoading(false);
    }
  };

  const handleApply = () => {
    if (scanResult) {
      onApplyData(scanResult);
      setScanResult(null);
      onClose();
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.modalContent}>
          <View style={styles.header}>
            <Text style={styles.title}>Quét tài liệu y tế bằng AI (OCR)</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.description}>
            Tải lên hoặc chụp ảnh Sổ khám bệnh, Đơn thuốc hoặc Kết quả xét nghiệm. AI Multimodal sẽ tự động phân tích và trích xuất dữ liệu chuẩn hóa.
          </Text>

          {!scanResult && !loading && (
            <View style={styles.sampleSection}>
              <Text style={styles.sectionTitle}>Chọn loại tài liệu mẫu để quét AI:</Text>
              
              <TouchableOpacity
                style={styles.sampleBtn}
                onPress={() => handleSimulatedScan('prescription')}
              >
                <Text style={styles.sampleIcon}>💊</Text>
                <View style={styles.sampleInfo}>
                  <Text style={styles.sampleTitle}>Quét Đơn thuốc & Liều dùng</Text>

                  <Text style={styles.sampleSub}>Tự động nhận diện tên thuốc, liều lượng, cách dùng</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.sampleBtn}
                onPress={() => handleSimulatedScan('lab_report')}
              >
                <Text style={styles.sampleIcon}>🧪</Text>
                <View style={styles.sampleInfo}>
                  <Text style={styles.sampleTitle}>Quét Phiếu xét nghiệm</Text>
                  <Text style={styles.sampleSub}>Tự động đọc chỉ số ALT, AST, Glucose, Uric Acid...</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.sampleBtn}
                onPress={() => handleSimulatedScan('exam_book')}
              >
                <Text style={styles.sampleIcon}>📖</Text>
                <View style={styles.sampleInfo}>
                  <Text style={styles.sampleTitle}>Quét Sổ khám bệnh & Chẩn đoán</Text>
                  <Text style={styles.sampleSub}>Nhận diện bệnh viện, ngày khám, chẩn đoán sơ bộ</Text>
                </View>
              </TouchableOpacity>
            </View>
          )}

          {loading && (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.loadingText}>AI Multimodal đang phân tích hình ảnh...</Text>
            </View>
          )}

          {scanResult && !loading && (
            <ScrollView style={styles.resultContainer}>
              <Text style={styles.resultHeader}>✨ Kết quả trích xuất AI:</Text>
              
              <View style={styles.fieldRow}>
                <Text style={styles.fieldLabel}>Bệnh viện / Cơ sở:</Text>
                <Text style={styles.fieldValue}>{scanResult.medicalFacility || 'Chưa nhận diện'}</Text>
              </View>

              <View style={styles.fieldRow}>
                <Text style={styles.fieldLabel}>Lý do khám / Chẩn đoán:</Text>
                <Text style={styles.fieldValue}>{scanResult.preliminaryDiagnosis || scanResult.reasonForVisit || 'Chưa nhận diện'}</Text>
              </View>

              <View style={styles.fieldRow}>
                <Text style={styles.fieldLabel}>Kết luận bác sĩ:</Text>
                <Text style={styles.fieldValue}>{scanResult.doctorConclusion || 'Chưa nhận diện'}</Text>
              </View>

              {scanResult.medications && scanResult.medications.length > 0 && (
                <View style={styles.medSection}>
                  <Text style={styles.medTitle}>Danh sách thuốc nhận diện được ({scanResult.medications.length}):</Text>
                  {scanResult.medications.map((m, idx) => (
                    <View key={idx} style={styles.medCard}>
                      <Text style={styles.medName}>• {m.name} ({m.dosage})</Text>
                      <Text style={styles.medDesc}>Cách dùng: {m.frequency}</Text>
                    </View>
                  ))}
                </View>
              )}

              <View style={styles.actionRow}>
                <Button
                  title="Thử quét lại"
                  variant="outline"
                  onPress={() => setScanResult(null)}
                  style={{ flex: 1, marginRight: spacing.xs }}
                />
                <Button
                  title="Nhập vào bệnh án"
                  onPress={handleApply}
                  style={{ flex: 1, marginLeft: spacing.xs }}
                />
              </View>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    padding: spacing.md,
    maxHeight: '85%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  title: {
    ...typography.h3,
    color: colors.primary,
  },
  closeBtn: {
    padding: spacing.xs,
  },
  closeText: {
    fontSize: 20,
    color: colors.textSecondary,
  },
  description: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },
  sampleSection: {
    marginVertical: spacing.sm,
  },
  sectionTitle: {
    ...typography.bodyBold,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  sampleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    padding: spacing.sm + 4,
    borderRadius: borderRadius.lg,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sampleIcon: {
    fontSize: 24,
    marginRight: spacing.sm,
  },
  sampleInfo: {
    flex: 1,
  },
  sampleTitle: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  sampleSub: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  loadingBox: {
    padding: spacing.xl,
    alignItems: 'center',
  },
  loadingText: {
    ...typography.body,
    color: colors.textPrimary,
    marginTop: spacing.md,
  },
  resultContainer: {
    maxHeight: 350,
  },
  resultHeader: {
    ...typography.h4,
    color: colors.secondary,
    marginBottom: spacing.sm,
  },
  fieldRow: {
    marginBottom: spacing.xs + 2,
    backgroundColor: colors.background,
    padding: spacing.xs + 4,
    borderRadius: borderRadius.md,
  },
  fieldLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  fieldValue: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  medSection: {
    marginTop: spacing.xs,
    marginBottom: spacing.md,
  },
  medTitle: {
    ...typography.bodyBold,
    color: colors.primary,
    marginBottom: spacing.xs,
  },
  medCard: {
    backgroundColor: colors.primaryLight,
    padding: spacing.xs + 4,
    borderRadius: borderRadius.md,
    marginBottom: 4,
  },
  medName: {
    ...typography.bodyBold,
    color: colors.primaryDark,
  },
  medDesc: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  actionRow: {
    flexDirection: 'row',
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
});
