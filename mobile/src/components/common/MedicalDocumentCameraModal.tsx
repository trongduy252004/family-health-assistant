import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  SafeAreaView,
  Image,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { colors, typography, spacing, borderRadius } from '../../theme';
import { aiService } from '../../api/ai.service';
import { OCRResultData } from '../../types';

interface MedicalDocumentCameraModalProps {
  visible: boolean;
  onClose: () => void;
  onScanCompleted: (data: OCRResultData) => void;
}

export const MedicalDocumentCameraModal: React.FC<MedicalDocumentCameraModalProps> = ({
  visible,
  onClose,
  onScanCompleted,
}) => {
  const [flashOn, setFlashOn] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [previewImageUri, setPreviewImageUri] = useState<string | null>(null);
  const [documentType, setDocumentType] = useState<'prescription' | 'exam_book' | 'lab_report'>('exam_book');

  // Chụp ảnh trực tiếp từ Camera của điện thoại
  const handleCameraCapture = async () => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Quyền truy cập Camera',
          'Vui lòng cấp quyền Camera trong Cài đặt của điện thoại để chụp ảnh đơn thuốc và bệnh án trực tiếp.'
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.85,
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setPreviewImageUri(asset.uri);
        await executeOcrAnalysis(asset.base64, documentType);
      }
    } catch (e: any) {
      console.warn('Lỗi mở camera:', e);
      Alert.alert(
        'Không thể mở Camera',
        e?.message || 'Thiết bị không hỗ trợ Camera hoặc xảy ra lỗi khi mở máy ảnh.'
      );
    }
  };

  // Chọn ảnh từ Thư viện ảnh (Gallery / Photos)
  const handleGalleryPick = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Quyền truy cập Thư viện ảnh',
          'Vui lòng cấp quyền truy cập bộ sưu tập ảnh để chọn ảnh bệnh án.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.85,
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setPreviewImageUri(asset.uri);
        await executeOcrAnalysis(asset.base64, documentType);
      }
    } catch (e: any) {
      console.warn('Lỗi mở thư viện:', e);
      Alert.alert('Không thể mở Thư viện', e?.message || 'Xảy ra lỗi khi mở bộ sưu tập ảnh.');
    }
  };

  // Chạy thử với dữ liệu mẫu (cho máy ảo / giả lập không có camera)
  const handleSimulatedDemo = async (sampleType: 'exam_book' | 'prescription' | 'lab_report') => {
    setPreviewImageUri(null);
    await executeOcrAnalysis(null, sampleType);
  };

  // Gửi ảnh Base64 lên AI Gemini Multimodal OCR
  const executeOcrAnalysis = async (base64Data?: string | null, docType: string = 'exam_book') => {
    setIsProcessing(true);
    try {
      const result = await aiService.ocrScanDocument({
        documentType: docType as any,
        imageBase64: base64Data ? `data:image/jpeg;base64,${base64Data}` : 'sample_document_mock_data',
      });

      setIsProcessing(false);
      setPreviewImageUri(null);
      onClose();
      // Chuyển dữ liệu bóc tách sang form xác nhận bệnh án
      onScanCompleted(result);
    } catch (err: any) {
      setIsProcessing(false);
      Alert.alert(
        'Lỗi nhận diện tài liệu',
        err?.response?.data?.message || err.message || 'Không thể trích xuất văn bản từ ảnh chụp.'
      );
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <SafeAreaView style={styles.safeContainer}>
        {/* Top Header matching Figma: 07 - Camera Chup anh benh an */}
        <View style={styles.topHeader}>
          <TouchableOpacity
            onPress={() => {
              setPreviewImageUri(null);
              onClose();
            }}
            style={styles.iconBtn}
          >
            <Text style={styles.backArrow}>‹</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Chụp ảnh bệnh án (AI OCR)</Text>
          <TouchableOpacity
            onPress={() => setFlashOn(!flashOn)}
            style={[styles.iconBtn, flashOn && styles.iconBtnActive]}
          >
            <Text style={styles.iconSymbol}>{flashOn ? '⚡' : '💡'}</Text>
          </TouchableOpacity>
        </View>

        {/* Document type selector */}
        <View style={styles.docTypeRow}>
          <TouchableOpacity
            style={[styles.docTypeTab, documentType === 'exam_book' && styles.docTypeTabActive]}
            onPress={() => setDocumentType('exam_book')}
          >
            <Text style={[styles.docTypeText, documentType === 'exam_book' && styles.docTypeTextActive]}>
              📖 Sổ khám
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.docTypeTab, documentType === 'prescription' && styles.docTypeTabActive]}
            onPress={() => setDocumentType('prescription')}
          >
            <Text style={[styles.docTypeText, documentType === 'prescription' && styles.docTypeTextActive]}>
              💊 Đơn thuốc
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.docTypeTab, documentType === 'lab_report' && styles.docTypeTabActive]}
            onPress={() => setDocumentType('lab_report')}
          >
            <Text style={[styles.docTypeText, documentType === 'lab_report' && styles.docTypeTextActive]}>
              🧪 Xét nghiệm
            </Text>
          </TouchableOpacity>
        </View>

        {/* Camera Viewport with Rectangular Document Frame */}
        <View style={styles.cameraViewport}>
          {isProcessing ? (
            /* Loading State matching Figma: 03 - OCR Dang nhan dien benh an */
            <View style={styles.processingCard}>
              {previewImageUri ? (
                <Image source={{ uri: previewImageUri }} style={styles.previewThumbnail} />
              ) : null}
              <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: spacing.sm }} />
              <Text style={styles.processingTitle}>Đang nhận diện bệnh án...</Text>
              <Text style={styles.processingSub}>
                AI Multimodal đang quét ảnh chụp, tự động trích xuất cơ sở khám, chẩn đoán và đơn thuốc.
              </Text>
            </View>
          ) : (
            <View style={styles.documentFrame}>
              {/* 4 Emerald Green Corner Guides */}
              <View style={[styles.corner, styles.cornerTL]} />
              <View style={[styles.corner, styles.cornerTR]} />
              <View style={[styles.corner, styles.cornerBL]} />
              <View style={[styles.corner, styles.cornerBR]} />

              {previewImageUri ? (
                <Image source={{ uri: previewImageUri }} style={styles.capturedPhotoPreview} />
              ) : (
                /* Document Placeholder Lines */
                <View style={styles.docPreviewPlaceholder}>
                  <View style={styles.docLineHeader} />
                  <View style={styles.docLine} />
                  <View style={styles.docLine} />
                  <View style={[styles.docLine, { width: '60%' }]} />
                  <View style={[styles.docLine, { marginTop: spacing.md }]} />
                  <View style={[styles.docLine, { width: '80%' }]} />
                </View>
              )}

              <Text style={styles.guideText}>
                {previewImageUri
                  ? 'Đang chuẩn bị gửi ảnh lên AI...'
                  : `Căn chỉnh tờ ${documentType === 'exam_book' ? 'sổ khám' : documentType === 'prescription' ? 'đơn thuốc' : 'xét nghiệm'} vào trong khung hình`}
              </Text>
            </View>
          )}

          {/* Bottom Shutter & Gallery Controls */}
          {!isProcessing ? (
            <View style={styles.bottomSection}>
              <View style={styles.bottomControls}>
                <TouchableOpacity
                  style={styles.galleryBtn}
                  onPress={handleGalleryPick}
                  activeOpacity={0.7}
                >
                  <Text style={styles.galleryIcon}>🖼️</Text>
                  <Text style={styles.galleryLabel}>Thư viện ảnh</Text>
                </TouchableOpacity>

                {/* Main Camera Shutter Button */}
                <TouchableOpacity
                  style={styles.shutterButton}
                  onPress={handleCameraCapture}
                  activeOpacity={0.8}
                >
                  <View style={styles.shutterInner} />
                </TouchableOpacity>

                {/* Simulated Quick Test Button */}
                <TouchableOpacity
                  style={styles.galleryBtn}
                  onPress={() => handleSimulatedDemo(documentType)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.galleryIcon}>✨</Text>
                  <Text style={styles.galleryLabel}>Dùng mẫu thử</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.shutterHint}>
                Bấm nút tròn ở giữa để chụp ảnh trực tiếp từ Camera điện thoại
              </Text>
            </View>
          ) : null}
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeContainer: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: '#0F172A',
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1E293B',
  },
  iconBtnActive: {
    backgroundColor: colors.primary,
  },
  backArrow: {
    color: '#FFFFFF',
    fontSize: 28,
    lineHeight: 28,
  },
  headerTitle: {
    ...typography.h2,
    color: '#FFFFFF',
    fontSize: 18,
  },
  iconSymbol: {
    fontSize: 18,
  },
  docTypeRow: {
    flexDirection: 'row',
    marginHorizontal: spacing.md,
    marginVertical: spacing.sm,
    backgroundColor: '#1E293B',
    borderRadius: borderRadius.md,
    padding: 3,
  },
  docTypeTab: {
    flex: 1,
    paddingVertical: spacing.xs + 2,
    alignItems: 'center',
    borderRadius: borderRadius.sm,
  },
  docTypeTabActive: {
    backgroundColor: colors.primary,
  },
  docTypeText: {
    ...typography.caption,
    color: '#94A3B8',
    fontWeight: '600',
  },
  docTypeTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  cameraViewport: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
  },
  documentFrame: {
    width: '85%',
    height: '68%',
    position: 'relative',
    backgroundColor: 'rgba(30, 41, 59, 0.4)',
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
  },
  corner: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderColor: colors.primary,
  },
  cornerTL: {
    top: 0,
    left: 0,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderTopLeftRadius: 10,
  },
  cornerTR: {
    top: 0,
    right: 0,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderTopRightRadius: 10,
  },
  cornerBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: 10,
  },
  cornerBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 10,
  },
  docPreviewPlaceholder: {
    width: '80%',
    padding: spacing.md,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: borderRadius.md,
    marginBottom: spacing.md,
  },
  docLineHeader: {
    width: '40%',
    height: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    borderRadius: 5,
    marginBottom: spacing.md,
    alignSelf: 'center',
  },
  docLine: {
    width: '100%',
    height: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 3,
    marginBottom: spacing.xs + 2,
  },
  guideText: {
    ...typography.caption,
    color: '#E2E8F0',
    textAlign: 'center',
    paddingHorizontal: spacing.sm,
    lineHeight: 18,
  },
  processingCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.xl,
    marginHorizontal: spacing.lg,
    alignItems: 'center',
    marginTop: '30%',
  },
  processingTitle: {
    ...typography.h2,
    color: colors.primary,
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  processingSub: {
    ...typography.bodyRegular,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
  previewThumbnail: {
    width: 120,
    height: 120,
    borderRadius: borderRadius.lg,
    borderWidth: 2,
    borderColor: colors.primary,
    marginBottom: spacing.xs,
  },
  capturedPhotoPreview: {
    width: '100%',
    height: '100%',
    borderRadius: borderRadius.lg,
    resizeMode: 'cover',
  },
  bottomSection: {
    width: '100%',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  bottomControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    width: '100%',
    paddingHorizontal: spacing.xl,
    marginBottom: spacing.sm,
  },
  galleryBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 80,
  },
  galleryIcon: {
    fontSize: 26,
    marginBottom: 4,
  },
  galleryLabel: {
    ...typography.caption,
    color: '#94A3B8',
    fontSize: 11,
    textAlign: 'center',
  },
  shutterButton: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  shutterInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.primary,
  },
  shutterHint: {
    ...typography.caption,
    color: '#94A3B8',
    fontSize: 11,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
});
