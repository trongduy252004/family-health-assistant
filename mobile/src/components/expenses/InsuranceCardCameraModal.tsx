import React, { useState, useEffect, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  Platform,
  ActivityIndicator,
  Image,
  Alert,
  useWindowDimensions,
} from 'react-native';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import {
  captureInsuranceCardPhoto,
  pickInsuranceCardFromGallery,
  CapturedImageResult,
} from '../../utils/cameraHelper';

import { AppIcon } from '../common/AppIcon';
interface InsuranceCardCameraModalProps {
  visible: boolean;
  onClose: () => void;
  onCapture: (result: CapturedImageResult) => void;
}

export const InsuranceCardCameraModal: React.FC<InsuranceCardCameraModalProps> = ({
  visible,
  onClose,
  onCapture,
}) => {
  const { width: windowWidth } = useWindowDimensions();
  // Kích thước khung tỉ lệ chuẩn 100 : 65 mm của thẻ BHYT Việt Nam
  const CARD_WIDTH = Math.max(260, Math.min(320, (windowWidth || 360) - 48));
  const CARD_HEIGHT = Math.round((CARD_WIDTH * 65) / 100); // ~1.5385 ratio
  const screenW = windowWidth || 375;

  const [capturedPhoto, setCapturedPhoto] = useState<CapturedImageResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [webStreamActive, setWebStreamActive] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  // Khởi động WebRTC stream trên Web
  useEffect(() => {
    if (!visible) {
      stopWebStream();
      setCapturedPhoto(null);
      setLoading(false);
      return;
    }

    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && Boolean((navigator as any).mediaDevices?.getUserMedia)) {
      startWebStream();
    }

    return () => {
      stopWebStream();
    };
  }, [visible]);

  const startWebStream = async () => {
    try {
      setLoading(true);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });

      mediaStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setWebStreamActive(true);
      }
    } catch (e) {
      console.log('Không thể khởi động WebRTC stream, dùng chế độ chụp ảnh fallback:', e);
      setWebStreamActive(false);
    } finally {
      setLoading(false);
    }
  };

  const stopWebStream = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setWebStreamActive(false);
  };

  // Chụp và cắt chính xác phần ảnh trong khung 100:65 từ WebRTC Video
  const handleCaptureFromWebStream = () => {
    const video = videoRef.current;
    if (!video || !webStreamActive) {
      handleNativeCameraCapture();
      return;
    }

    try {
      setLoading(true);
      const videoW = video.videoWidth;
      const videoH = video.videoHeight;

      if (!videoW || !videoH) {
        handleNativeCameraCapture();
        return;
      }

      // Vùng hiển thị video và khung chụp
      const containerW = containerRef.current?.clientWidth || screenW;
      const containerH = containerRef.current?.clientHeight || 400;

      // Tính scale của video hiển thị dạng "cover"
      const videoAspect = videoW / videoH;
      const containerAspect = containerW / containerH;
      let renderW: number;
      let renderH: number;
      let offsetX: number;
      let offsetY: number;

      if (containerAspect > videoAspect) {
        renderW = containerW;
        renderH = containerW / videoAspect;
        offsetX = 0;
        offsetY = (containerH - renderH) / 2;
      } else {
        renderH = containerH;
        renderW = containerH * videoAspect;
        offsetX = (containerW - renderW) / 2;
        offsetY = 0;
      }

      // Tọa độ khung thẻ 100:65 nằm ở giữa container
      const frameX = (containerW - CARD_WIDTH) / 2;
      const frameY = (containerH - CARD_HEIGHT) / 2;

      // Ánh xạ tọa độ khung trên màn hình về tọa độ điểm ảnh gốc trong video
      const scale = videoW / renderW;
      const cropX = Math.max(0, (frameX - offsetX) * scale);
      const cropY = Math.max(0, (frameY - offsetY) * scale);
      const cropW = Math.min(videoW - cropX, CARD_WIDTH * scale);
      const cropH = Math.min(videoH - cropY, CARD_HEIGHT * scale);

      // Vẽ lên Canvas và chỉ lấy đúng phần khung 100:65
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = Math.round((1200 * 65) / 100); // 1200 x 780 px chuẩn HD 100:65

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setLoading(false);
        return;
      }

      ctx.drawImage(video, cropX, cropY, cropW, cropH, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      const cleanBase64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;

      setCapturedPhoto({
        uri: dataUrl,
        base64: cleanBase64,
        name: 'bhyt_card_100x65.jpg',
      });
    } catch (err) {
      console.warn('Lỗi khi cắt ảnh từ video stream:', err);
      handleNativeCameraCapture();
    } finally {
      setLoading(false);
    }
  };

  // Mở Camera Native (hoặc Fallback) với khóa khung cắt 100:65
  const handleNativeCameraCapture = async () => {
    try {
      setLoading(true);
      const photo = await captureInsuranceCardPhoto();
      if (photo) {
        setCapturedPhoto(photo);
      }
    } catch (e: any) {
      Alert.alert('Lỗi', e?.message || 'Không thể chụp ảnh thẻ BHYT.');
    } finally {
      setLoading(false);
    }
  };

  // Chọn ảnh từ Thư viện và cắt theo khung 100:65
  const handleGalleryPick = async () => {
    try {
      setLoading(true);
      const photo = await pickInsuranceCardFromGallery();
      if (photo) {
        setCapturedPhoto(photo);
      }
    } catch (e: any) {
      Alert.alert('Lỗi', e?.message || 'Không thể tải ảnh từ thư viện.');
    } finally {
      setLoading(false);
    }
  };

  // Xác nhận sử dụng ảnh đã cắt theo đúng khung
  const handleConfirmPhoto = () => {
    if (capturedPhoto) {
      stopWebStream();
      onCapture(capturedPhoto);
      onClose();
    }
  };

  // Chụp lại
  const handleRetake = () => {
    setCapturedPhoto(null);
    if (Platform.OS === 'web' && !mediaStreamRef.current) {
      startWebStream();
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <View style={styles.modalContainer}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
            <Text style={styles.closeText}><AppIcon name="close" /> Đóng</Text>
          </TouchableOpacity>
          <Text style={styles.topBarTitle}>Khung Chụp Thẻ BHYT</Text>
          <View style={styles.topBarPlaceholder} />
        </View>

        {/* Chế độ xem trước ảnh đã cắt */}
        {capturedPhoto ? (
          <View style={styles.previewContainer}>
            <Text style={styles.previewTitle}>Ảnh thẻ đã được cắt theo tỉ lệ 100:65</Text>
            <Text style={styles.previewSub}>
              Ảnh chỉ lưu trọn vẹn phần thẻ BHYT trong khung ngắm chuẩn
            </Text>

            <View style={styles.previewCardWrapper}>
              <Image
                source={{ uri: capturedPhoto.uri }}
                style={[styles.previewCardImage, { width: CARD_WIDTH, height: CARD_HEIGHT }]}
                resizeMode="cover"
              />
              <View style={styles.ratioBadge}>
                <Text style={styles.ratioBadgeText}>100 × 65 mm</Text>
              </View>
            </View>

            <View style={styles.previewActionsRow}>
              <TouchableOpacity
                style={[styles.actionBtn, styles.retakeBtn]}
                onPress={handleRetake}
                activeOpacity={0.8}
              >
                <Text style={styles.retakeBtnText}><AppIcon name="camera-outline" /> Chụp lại</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionBtn, styles.usePhotoBtn]}
                onPress={handleConfirmPhoto}
                activeOpacity={0.8}
              >
                <Text style={styles.usePhotoBtnText}><AppIcon name="check" /> Sử dụng ảnh này</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          /* Chế độ Camera & Khung Ngắm Căn Chỉnh */
          <View style={styles.viewfinderSection}>
            <View
              ref={containerRef as any}
              style={styles.cameraViewport}
            >
              {/* Web Live Video Element */}
              {Platform.OS === 'web' && typeof document !== 'undefined'
                ? React.createElement('video', {
                    ref: videoRef,
                    playsInline: true,
                    muted: true,
                    autoPlay: true,
                    style: {
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      zIndex: 1,
                    },
                  })
                : null}

              {/* Lớp phủ làm mờ xung quanh và để lộ khung ngắm trong suốt */}
              <View style={styles.overlayContainer}>
                {/* Hướng dẫn căn chỉnh */}
                <View style={styles.guideTextContainer}>
                  <Text style={styles.guideTitle}>CĂN CHỈNH THẺ VÀO KHUNG</Text>
                  <Text style={styles.guideSub}>
                    Khung tỉ lệ 100:65 mm • Chỉ lưu phần ảnh bên trong khung
                  </Text>
                </View>

                {/* Khung thẻ 100:65 mm với 4 góc căn chỉnh */}
                <View
                  style={[
                    styles.cardFrame,
                    {
                      width: CARD_WIDTH,
                      height: CARD_HEIGHT,
                    },
                  ]}
                >
                  {/* 4 Góc định vị (Corner Brackets) */}
                  <View style={[styles.cornerBracket, styles.topLeftCorner]} />
                  <View style={[styles.cornerBracket, styles.topRightCorner]} />
                  <View style={[styles.cornerBracket, styles.bottomLeftCorner]} />
                  <View style={[styles.cornerBracket, styles.bottomRightCorner]} />

                  {/* Watermark mờ hướng dẫn */}
                  <View style={styles.cardWatermark}>
                    <AppIcon name="credit-card-outline" style={styles.cardWatermarkIcon} standalone />
                    <Text style={styles.cardWatermarkText}>MẶT TRƯỚC THẺ BHYT</Text>
                    <Text style={styles.cardWatermarkDim}>100 × 65 mm</Text>
                  </View>

                  {/* Vạch căn chỉnh ngang */}
                  <View style={styles.scanLine} />
                </View>

                <Text style={styles.bottomHint}>
                  Giữ thẻ nằm ngang, song song với màn hình điện thoại
                </Text>
              </View>

              {loading && (
                <View style={styles.loadingOverlay}>
                  <ActivityIndicator size="large" color="#10B981" />
                  <Text style={styles.loadingText}>Đang xử lý ảnh thẻ...</Text>
                </View>
              )}
            </View>

            {/* Bottom Controls */}
            <View style={styles.bottomControls}>
              <TouchableOpacity
                style={styles.galleryShortcutBtn}
                onPress={handleGalleryPick}
                activeOpacity={0.8}
              >
                <AppIcon name="image-outline" style={styles.galleryShortcutIcon} standalone />
                <Text style={styles.galleryShortcutText}>Thư viện</Text>
              </TouchableOpacity>

              {/* Nút Chụp chính */}
              <TouchableOpacity
                style={styles.shutterButtonOuter}
                onPress={webStreamActive ? handleCaptureFromWebStream : handleNativeCameraCapture}
                activeOpacity={0.8}
              >
                <View style={styles.shutterButtonInner} />
              </TouchableOpacity>

              <View style={styles.controlPlaceholder} />
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingTop: Platform.OS === 'ios' ? 44 : spacing.md,
    paddingBottom: spacing.sm,
    backgroundColor: '#0F172A',
    zIndex: 10,
  },
  closeBtn: {
    padding: spacing.xs,
  },
  closeText: {
    color: '#94A3B8',
    fontSize: 14,
    fontWeight: '600',
  },
  topBarTitle: {
    ...typography.h3,
    color: '#F8FAFC',
    fontSize: 16,
  },
  topBarPlaceholder: {
    width: 50,
  },
  viewfinderSection: {
    flex: 1,
    justifyContent: 'space-between',
  },
  cameraViewport: {
    flex: 1,
    position: 'relative',
    backgroundColor: '#1E293B',
    overflow: 'hidden',
  },
  overlayContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 2,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  guideTextContainer: {
    alignItems: 'center',
    marginBottom: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  guideTitle: {
    color: '#10B981',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  guideSub: {
    color: '#CBD5E1',
    fontSize: 12,
    textAlign: 'center',
  },
  cardFrame: {
    position: 'relative',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  cornerBracket: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderColor: '#10B981',
  },
  topLeftCorner: {
    top: -1,
    left: -1,
    borderTopWidth: 3.5,
    borderLeftWidth: 3.5,
    borderTopLeftRadius: 10,
  },
  topRightCorner: {
    top: -1,
    right: -1,
    borderTopWidth: 3.5,
    borderRightWidth: 3.5,
    borderTopRightRadius: 10,
  },
  bottomLeftCorner: {
    bottom: -1,
    left: -1,
    borderBottomWidth: 3.5,
    borderLeftWidth: 3.5,
    borderBottomLeftRadius: 10,
  },
  bottomRightCorner: {
    bottom: -1,
    right: -1,
    borderBottomWidth: 3.5,
    borderRightWidth: 3.5,
    borderBottomRightRadius: 10,
  },
  cardWatermark: {
    alignItems: 'center',
    opacity: 0.5,
  },
  cardWatermarkIcon: {
    fontSize: 32,
    marginBottom: 2,
  },
  cardWatermarkText: {
    color: '#F8FAFC',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  cardWatermarkDim: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  scanLine: {
    position: 'absolute',
    left: 12,
    right: 12,
    height: 1.5,
    backgroundColor: 'rgba(16, 185, 129, 0.45)',
  },
  bottomHint: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: spacing.md,
    fontStyle: 'italic',
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
  },
  loadingText: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '600',
    marginTop: spacing.sm,
  },
  bottomControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    backgroundColor: '#0F172A',
  },
  galleryShortcutBtn: {
    alignItems: 'center',
    width: 60,
  },
  galleryShortcutIcon: {
    fontSize: 24,
    marginBottom: 2,
  },
  galleryShortcutText: {
    color: '#CBD5E1',
    fontSize: 11,
    fontWeight: '600',
  },
  shutterButtonOuter: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  shutterButtonInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#10B981',
  },
  controlPlaceholder: {
    width: 60,
  },
  previewContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  previewTitle: {
    color: '#10B981',
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
    textAlign: 'center',
  },
  previewSub: {
    color: '#94A3B8',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: spacing.xl,
    maxWidth: 280,
  },
  previewCardWrapper: {
    position: 'relative',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#10B981',
    ...shadows.medium,
    marginBottom: spacing.xl,
    backgroundColor: '#1E293B',
  },
  previewCardImage: {
    borderRadius: 12,
  },
  ratioBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  ratioBadgeText: {
    color: '#10B981',
    fontSize: 10,
    fontWeight: '700',
  },
  previewActionsRow: {
    flexDirection: 'row',
    gap: spacing.md,
    width: '100%',
    maxWidth: 320,
  },
  actionBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retakeBtn: {
    backgroundColor: '#334155',
  },
  retakeBtnText: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '600',
  },
  usePhotoBtn: {
    backgroundColor: '#10B981',
  },
  usePhotoBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
