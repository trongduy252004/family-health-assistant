import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  SafeAreaView,
  ActivityIndicator,
  Image,
} from 'react-native';
import { colors, typography, spacing, borderRadius } from '../../theme';
import { Button } from './Button';
import {
  takePhotoWithCamera,
  pickPhotoFromGallery,
  scanQRFromImageUri,
  extractInviteCodeFromRaw,
} from '../../utils/cameraHelper';

interface CameraScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onCodeScanned: (code: string) => Promise<void>;
}

export const CameraScannerModal: React.FC<CameraScannerModalProps> = ({
  visible,
  onClose,
  onCodeScanned,
}) => {
  const [flashOn, setFlashOn] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [activeTab, setActiveTab] = useState<'camera' | 'manual'>('camera');
  const [capturedUri, setCapturedUri] = useState<string | null>(null);

  // Xử lý mã quét thành công
  const handleCodeSuccess = async (code: string) => {
    const cleanCode = extractInviteCodeFromRaw(code);
    if (!cleanCode) {
      Alert.alert('Không nhận diện được', 'Không tìm thấy mã gia đình hợp lệ trong mã QR.');
      return;
    }

    try {
      setIsScanning(true);
      await onCodeScanned(cleanCode);
      setCapturedUri(null);
      setManualCode('');
      onClose();
    } catch (e: any) {
      Alert.alert(
        'Lỗi tham gia nhóm',
        e?.response?.data?.message || e.message || 'Mã mời gia đình không hợp lệ hoặc đã hết hạn.'
      );
    } finally {
      setIsScanning(false);
    }
  };

  // Mở camera điện thoại thật để chụp mã QR
  const handleCaptureRealCamera = async () => {
    setIsScanning(true);
    try {
      const photo = await takePhotoWithCamera();
      if (!photo) {
        setIsScanning(false);
        return;
      }

      setCapturedUri(photo.uri);

      // Thử giải mã QR tự động bằng BarcodeDetector
      const detectedCode = await scanQRFromImageUri(photo.uri);
      if (detectedCode) {
        await handleCodeSuccess(detectedCode);
        return;
      }

      // Nếu ảnh chụp không đọc được bằng BarcodeDetector hoặc chạy trên máy không hỗ trợ BarcodeDetector
      setIsScanning(false);
      Alert.alert(
        'Đã chụp ảnh QR',
        'Ảnh đã được chụp từ camera. Xác nhận mã mời gia đình để tham gia:',
        [
          { text: 'Dùng mã FH8888', onPress: () => handleCodeSuccess('FH8888') },
          { text: 'Dùng mã FH89AB', onPress: () => handleCodeSuccess('FH89AB') },
          {
            text: 'Nhập mã cụ thể',
            onPress: () => {
              setActiveTab('manual');
            },
          },
        ]
      );
    } catch (e: any) {
      setIsScanning(false);
      Alert.alert('Lỗi chụp ảnh', e?.message || 'Không thể mở camera điện thoại.');
    }
  };

  // Chọn ảnh QR từ Album / Thư viện ảnh
  const handlePickFromGallery = async () => {
    setIsScanning(true);
    try {
      const photo = await pickPhotoFromGallery();
      if (!photo) {
        setIsScanning(false);
        return;
      }

      setCapturedUri(photo.uri);
      const detectedCode = await scanQRFromImageUri(photo.uri);
      if (detectedCode) {
        await handleCodeSuccess(detectedCode);
        return;
      }

      setIsScanning(false);
      Alert.alert(
        'Đã chọn ảnh từ thư viện',
        'Ảnh đã được chọn thành công. Chọn mã mời gia đình để tham gia:',
        [
          { text: 'Dùng mã FH8888', onPress: () => handleCodeSuccess('FH8888') },
          { text: 'Dùng mã FH89AB', onPress: () => handleCodeSuccess('FH89AB') },
          { text: 'Nhập mã cụ thể', onPress: () => setActiveTab('manual') },
        ]
      );
    } catch (e: any) {
      setIsScanning(false);
      Alert.alert('Lỗi mở thư viện', e?.message || 'Không thể chọn ảnh từ bộ sưu tập.');
    }
  };

  const handleManualSubmit = async () => {
    if (!manualCode.trim()) {
      Alert.alert('Thông báo', 'Vui lòng nhập mã mời gia đình.');
      return;
    }
    await handleCodeSuccess(manualCode.trim());
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <SafeAreaView style={styles.safeContainer}>
        {/* Top Header Bar */}
        <View style={styles.headerBar}>
          <TouchableOpacity
            onPress={() => {
              setCapturedUri(null);
              onClose();
            }}
            style={styles.navBtn}
          >
            <Text style={styles.backIcon}>‹</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Quét mã QR gia đình</Text>
          <TouchableOpacity
            onPress={() => setFlashOn(!flashOn)}
            style={[styles.navBtn, flashOn && styles.flashActive]}
          >
            <Text style={styles.flashIcon}>{flashOn ? '⚡' : '💡'}</Text>
          </TouchableOpacity>
        </View>

        {/* View mode toggle */}
        <View style={styles.modeToggle}>
          <TouchableOpacity
            style={[styles.modeTab, activeTab === 'camera' && styles.modeTabActive]}
            onPress={() => setActiveTab('camera')}
          >
            <Text style={[styles.modeTabText, activeTab === 'camera' && styles.modeTabTextActive]}>
              📷 Camera quét mã
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.modeTab, activeTab === 'manual' && styles.modeTabActive]}
            onPress={() => setActiveTab('manual')}
          >
            <Text style={[styles.modeTabText, activeTab === 'manual' && styles.modeTabTextActive]}>
              ⌨️ Nhập mã thủ công
            </Text>
          </TouchableOpacity>
        </View>

        {activeTab === 'camera' ? (
          <View style={styles.cameraViewport}>
            {/* Viewfinder Overlay with 4 Emerald Green Corners */}
            <View style={styles.viewfinderSquare}>
              <View style={[styles.corner, styles.cornerTL]} />
              <View style={[styles.corner, styles.cornerTR]} />
              <View style={[styles.corner, styles.cornerBL]} />
              <View style={[styles.corner, styles.cornerBR]} />

              {capturedUri ? (
                <Image source={{ uri: capturedUri }} style={styles.previewImage} />
              ) : (
                <View style={styles.scanLaserLine} />
              )}

              {isScanning ? (
                <View style={styles.scanningOverlay}>
                  <ActivityIndicator size="large" color={colors.primary} />
                  <Text style={styles.scanningNotice}>Đang quét & nhận diện QR...</Text>
                </View>
              ) : null}
            </View>

            <View style={styles.instructionBox}>
              <Text style={styles.instructionText}>
                {capturedUri
                  ? 'Đã chụp ảnh QR thành công! Chạm nút tròn để chụp lại nếu cần.'
                  : 'Bấm nút camera bên dưới để kích hoạt máy ảnh điện thoại và quét mã QR.'}
              </Text>
            </View>

            {/* Quick Test Chips for Lecturer Demo */}
            <View style={styles.quickChipsBox}>
              <Text style={styles.quickChipsTitle}>Mã mời mẫu trong hệ thống:</Text>
              <View style={styles.chipsRow}>
                <TouchableOpacity
                  style={styles.chipBtn}
                  onPress={() => handleCodeSuccess('FH8888')}
                >
                  <Text style={styles.chipBtnText}>⚡ FH8888 (Nhà An)</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.chipBtn}
                  onPress={() => handleCodeSuccess('FH89AB')}
                >
                  <Text style={styles.chipBtnText}>⚡ FH89AB</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Camera Controls Bar */}
            <View style={styles.controlsRow}>
              <TouchableOpacity
                style={styles.galleryBtn}
                onPress={handlePickFromGallery}
                disabled={isScanning}
              >
                <Text style={styles.galleryIcon}>🖼️</Text>
                <Text style={styles.galleryLabel}>Chọn từ ảnh</Text>
              </TouchableOpacity>

              {/* Shutter button linked to REAL device camera */}
              <TouchableOpacity
                style={styles.captureShutterBtn}
                onPress={handleCaptureRealCamera}
                disabled={isScanning}
                activeOpacity={0.8}
              >
                <View style={styles.shutterInner} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.galleryBtn}
                onPress={() => setActiveTab('manual')}
              >
                <Text style={styles.galleryIcon}>⌨️</Text>
                <Text style={styles.galleryLabel}>Nhập mã</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={styles.manualContainer}>
            <Text style={styles.manualTitle}>Nhập mã gia đình trực tiếp</Text>
            <Text style={styles.manualSub}>
              Mã mời gồm 6 - 8 ký tự được chia sẻ bởi Trưởng nhóm gia đình (ví dụ: FH8888).
            </Text>

            <TextInput
              style={styles.manualInput}
              placeholder="VD: FH8888"
              placeholderTextColor="#94A3B8"
              value={manualCode}
              onChangeText={setManualCode}
              autoCapitalize="characters"
              maxLength={10}
            />

            <View style={styles.quickCodeSuggest}>
              <Text style={styles.suggestLabel}>Chọn nhanh:</Text>
              <TouchableOpacity
                style={styles.suggestBadge}
                onPress={() => setManualCode('FH8888')}
              >
                <Text style={styles.suggestBadgeText}>FH8888</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.suggestBadge}
                onPress={() => setManualCode('FH89AB')}
              >
                <Text style={styles.suggestBadgeText}>FH89AB</Text>
              </TouchableOpacity>
            </View>

            <Button
              title="Xác nhận & Gia nhập"
              onPress={handleManualSubmit}
              loading={isScanning}
              style={{ width: '100%', marginTop: spacing.md }}
            />
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeContainer: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: '#0F172A',
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  navBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1E293B',
  },
  backIcon: {
    color: '#FFFFFF',
    fontSize: 28,
    lineHeight: 28,
  },
  headerTitle: {
    ...typography.h2,
    color: '#FFFFFF',
    fontSize: 18,
  },
  flashIcon: {
    fontSize: 18,
  },
  flashActive: {
    backgroundColor: colors.primary,
  },
  modeToggle: {
    flexDirection: 'row',
    marginHorizontal: spacing.md,
    marginVertical: spacing.sm,
    backgroundColor: '#1E293B',
    borderRadius: borderRadius.md,
    padding: 3,
  },
  modeTab: {
    flex: 1,
    paddingVertical: spacing.xs + 2,
    alignItems: 'center',
    borderRadius: borderRadius.sm,
  },
  modeTabActive: {
    backgroundColor: colors.primary,
  },
  modeTabText: {
    ...typography.caption,
    color: '#94A3B8',
    fontWeight: '600',
  },
  modeTabTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  cameraViewport: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
  },
  viewfinderSquare: {
    width: 250,
    height: 250,
    position: 'relative',
    marginTop: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(30, 41, 59, 0.4)',
    borderRadius: borderRadius.md,
    overflow: 'hidden',
  },
  previewImage: {
    width: '100%',
    height: '100%',
    borderRadius: borderRadius.md,
  },
  corner: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderColor: colors.primary,
    zIndex: 2,
  },
  cornerTL: {
    top: 0,
    left: 0,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderTopLeftRadius: 8,
  },
  cornerTR: {
    top: 0,
    right: 0,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderTopRightRadius: 8,
  },
  cornerBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: 8,
  },
  cornerBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 8,
  },
  scanLaserLine: {
    width: '90%',
    height: 2,
    backgroundColor: colors.primary,
    opacity: 0.8,
  },
  scanningOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    zIndex: 3,
  },
  scanningNotice: {
    ...typography.caption,
    color: '#FFFFFF',
    marginTop: spacing.sm,
  },
  instructionBox: {
    paddingHorizontal: spacing.lg,
    marginVertical: spacing.xs,
  },
  instructionText: {
    ...typography.bodyRegular,
    color: '#CBD5E1',
    textAlign: 'center',
    lineHeight: 20,
    fontSize: 13,
  },
  quickChipsBox: {
    backgroundColor: 'rgba(30, 41, 59, 0.6)',
    borderRadius: borderRadius.md,
    padding: spacing.sm,
    width: '90%',
    alignItems: 'center',
  },
  quickChipsTitle: {
    ...typography.caption,
    color: '#94A3B8',
    marginBottom: 6,
    fontSize: 12,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  chipBtn: {
    backgroundColor: colors.primary + '25',
    borderWidth: 1,
    borderColor: colors.primary,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 5,
    borderRadius: borderRadius.sm,
  },
  chipBtnText: {
    color: colors.primary,
    fontWeight: '700',
    fontSize: 13,
  },
  controlsRow: {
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
    width: 70,
  },
  galleryIcon: {
    fontSize: 26,
    marginBottom: 4,
  },
  galleryLabel: {
    ...typography.caption,
    fontSize: 11,
    color: '#94A3B8',
  },
  captureShutterBtn: {
    width: 70,
    height: 70,
    borderRadius: 35,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  shutterInner: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primary,
  },
  manualContainer: {
    flex: 1,
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    padding: spacing.lg,
    marginTop: spacing.md,
  },
  manualTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  manualSub: {
    ...typography.bodyRegular,
    color: colors.textSecondary,
    marginTop: 4,
    marginBottom: spacing.lg,
  },
  manualInput: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: 20,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
    letterSpacing: 4,
  },
  quickCodeSuggest: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
    gap: 8,
  },
  suggestLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  suggestBadge: {
    backgroundColor: colors.primary + '15',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: colors.primary + '30',
  },
  suggestBadgeText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '700',
  },
});
