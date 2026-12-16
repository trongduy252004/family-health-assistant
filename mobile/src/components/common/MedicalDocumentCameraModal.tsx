import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  Platform,
} from 'react-native';
import { Modal } from './SafeModal';
import { colors, typography, spacing, borderRadius } from '../../theme';
import { aiService } from '../../api/ai.service';
import { OCRResultData } from '../../types';
import { takeDocumentPhoto, pickDocumentPhotos } from '../../utils/cameraHelper';
import { confirmDialog } from '../../utils/confirmDialog';

import { AppIcon, withIcons } from './AppIcon';
type DocHint = 'auto' | 'exam' | 'periodic' | 'prescription' | 'lab_test' | 'discharge' | 'vaccination';
const DOC_HINTS: { key: DocHint; label: string; guide: string }[] = [
  { key: 'auto', label: '✨ Tự nhận diện', guide: 'giấy tờ y tế' },
  { key: 'exam', label: '📖 Phiếu khám', guide: 'phiếu khám / sổ khám' },
  { key: 'periodic', label: '📅 Khám định kỳ', guide: 'phiếu khám sức khỏe định kỳ' },
  { key: 'prescription', label: '💊 Đơn thuốc', guide: 'đơn thuốc' },
  { key: 'lab_test', label: '🧪 Xét nghiệm', guide: 'phiếu xét nghiệm' },
  { key: 'discharge', label: '🏥 Giấy ra viện', guide: 'giấy ra viện' },
  { key: 'vaccination', label: '💉 Phiếu tiêm', guide: 'phiếu tiêm chủng' },
];

/** Số trang tối đa của một giấy tờ trong một lần quét (khớp giới hạn của máy chủ) */
const MAX_PAGES = 6;

interface MedicalDocumentCameraModalProps {
  visible: boolean;
  onClose: () => void;
  onScanCompleted: (data: OCRResultData) => void;
}

type Page = { uri: string; base64: string };

/**
 * Màn hình quét giấy tờ y tế 1 hoặc nhiều trang.
 *
 * Luồng:
 *  1. Mở màn hình → mở ngay camera chụp trang 1 (huỷ camera thì ở lại màn hình chờ, có nút chụp / thư viện).
 *  2. Sau mỗi lần chụp/chọn → màn hình "xem lại các trang": ảnh lớn của trang đang chọn, dải ảnh nhỏ các trang
 *     (chạm để xem, × để bỏ, ô "+" để chụp thêm) và thanh thao tác cố định ở đáy:
 *     [Chụp thêm trang] [Thư viện] + nút chính [Nhận diện N trang bằng AI].
 *  3. Đang nhận diện → thẻ tiến trình có nút Huỷ; lỗi → báo lỗi và quay lại bước 2, các trang vẫn giữ nguyên.
 *  4. Thành công → đóng màn hình và mở form xác nhận bệnh án đã điền sẵn.
 */
export const MedicalDocumentCameraModal: React.FC<MedicalDocumentCameraModalProps> = ({
  visible,
  onClose,
  onScanCompleted,
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [documentType, setDocumentType] = useState<DocHint>('auto');
  const [pages, setPages] = useState<Page[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [busyPicking, setBusyPicking] = useState(false);
  const autoLaunchedRef = useRef(false);
  // Mỗi lần gửi AI có một mã; bấm Huỷ thì đổi mã để bỏ qua kết quả trả về muộn
  const requestIdRef = useRef(0);
  const pagesStripRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const remaining = MAX_PAGES - pages.length;
  const guide = DOC_HINTS.find((d) => d.key === documentType)?.guide || 'giấy tờ';

  const resetState = () => {
    setIsProcessing(false);
    setPages([]);
    setSelectedIndex(0);
    setBusyPicking(false);
  };

  // Mở thẳng camera khi vào màn hình quét
  useEffect(() => {
    if (visible && !autoLaunchedRef.current) {
      autoLaunchedRef.current = true;
      resetState();
      // Chờ màn hình trượt lên xong mới mở camera: iOS bỏ qua lệnh mở camera khi một màn hình khác đang chuyển cảnh
      const timer = setTimeout(() => {
        handleCameraCapture();
      }, Platform.OS === 'ios' ? 600 : 300);
      return () => clearTimeout(timer);
    }
    if (!visible) {
      autoLaunchedRef.current = false;
      requestIdRef.current++;
      resetState();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const addPages = (added: { uri: string; base64?: string }[]) => {
    const valid = added.filter((p): p is Page => Boolean(p.base64));
    if (added.length > 0 && valid.length === 0) {
      Alert.alert('Không đọc được ảnh', 'Vui lòng chụp hoặc chọn lại ảnh.');
      return;
    }
    if (valid.length === 0) return;
    setPages((prev) => {
      const room = MAX_PAGES - prev.length;
      if (room <= 0) {
        Alert.alert('Đã đủ số trang', `Mỗi lần quét tối đa ${MAX_PAGES} trang.`);
        return prev;
      }
      if (valid.length > room) {
        Alert.alert('Đã đủ số trang', `Chỉ thêm ${room} ảnh đầu tiên. Mỗi lần quét tối đa ${MAX_PAGES} trang.`);
      }
      const next = [...prev, ...valid.slice(0, room)];
      // Chọn trang vừa thêm để người dùng kiểm tra ảnh có rõ không
      setSelectedIndex(next.length - 1);
      setTimeout(() => pagesStripRef.current?.scrollToEnd({ animated: true }), 50);
      return next;
    });
  };

  const handleCameraCapture = async () => {
    if (busyPicking) return;
    if (pages.length >= MAX_PAGES) {
      Alert.alert('Đã đủ số trang', `Mỗi lần quét tối đa ${MAX_PAGES} trang.`);
      return;
    }
    setBusyPicking(true);
    try {
      const photo = await takeDocumentPhoto();
      if (photo) addPages([photo]);
    } catch (e: any) {
      Alert.alert('Không thể mở Camera', e?.message || 'Thiết bị không hỗ trợ Camera hoặc xảy ra lỗi khi mở máy ảnh.');
    } finally {
      setBusyPicking(false);
    }
  };

  const handleGalleryPick = async () => {
    if (busyPicking) return;
    if (remaining <= 0) {
      Alert.alert('Đã đủ số trang', `Mỗi lần quét tối đa ${MAX_PAGES} trang.`);
      return;
    }
    setBusyPicking(true);
    try {
      const photos = await pickDocumentPhotos(remaining);
      addPages(photos);
    } catch (e: any) {
      Alert.alert('Không thể mở Thư viện', e?.message || 'Xảy ra lỗi khi mở bộ sưu tập ảnh.');
    } finally {
      setBusyPicking(false);
    }
  };

  const removePage = (idx: number) => {
    setPages((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      setSelectedIndex((cur) => Math.max(0, Math.min(cur > idx ? cur - 1 : cur, next.length - 1)));
      return next;
    });
  };

  const movePage = (idx: number, dir: -1 | 1) => {
    setPages((prev) => {
      const to = idx + dir;
      if (to < 0 || to >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[to]] = [next[to], next[idx]];
      setSelectedIndex(to);
      return next;
    });
  };

  const handleClose = () => {
    if (isProcessing) return;
    if (pages.length === 0) {
      onClose();
      return;
    }
    confirmDialog(
      'Bỏ các trang đã chụp?',
      `Bạn đã chụp ${pages.length} trang nhưng chưa nhận diện. Thoát bây giờ sẽ bỏ các trang này.`,
      onClose,
      'Bỏ và thoát',
      'Ở lại'
    );
  };

  const handleAnalyzePages = async () => {
    if (pages.length === 0 || isProcessing) return;
    await executeOcrAnalysis(
      pages.map((pg) => (pg.base64.startsWith('data:') ? pg.base64 : `data:image/jpeg;base64,${pg.base64}`)),
      documentType,
      pages.map((pg) => pg.uri)
    );
  };

  // Chạy thử với dữ liệu mẫu (khi không có sẵn giấy tờ thật)
  const handleSimulatedDemo = async () => {
    await executeOcrAnalysis(null, documentType);
  };

  const executeOcrAnalysis = async (images: string[] | null, docType: DocHint = 'auto', imageUris: string[] = []) => {
    const requestId = ++requestIdRef.current;
    setIsProcessing(true);
    try {
      const result = await aiService.ocrScanDocument({
        documentType: docType as any,
        ...(images && images.length > 1 ? { images } : { imageBase64: images?.[0] }),
      });
      if (requestId !== requestIdRef.current) return; // đã huỷ
      resetState();
      onClose();
      // Gửi kèm mọi trang đã chụp để form bệnh án đính kèm đủ, không chỉ trang đầu
      onScanCompleted({ ...result, scannedImageUri: imageUris[0], scannedImageUris: imageUris });
    } catch (err: any) {
      if (requestId !== requestIdRef.current) return;
      setIsProcessing(false);
      Alert.alert(
        'Chưa nhận diện được',
        `${err?.response?.data?.message || err?.message || 'Không thể đọc nội dung từ ảnh.'}\n\nCác trang đã chụp vẫn được giữ lại, bạn có thể chụp lại trang bị mờ rồi thử lại.`
      );
    }
  };

  const handleCancelProcessing = () => {
    requestIdRef.current++;
    setIsProcessing(false);
  };

  const selectedPage = pages[selectedIndex] || pages[pages.length - 1];
  const hasPages = pages.length > 0;

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={handleClose}>
      <View style={styles.safeContainer}>
        {/* Đầu trang */}
        <View style={styles.topHeader}>
          <TouchableOpacity
            onPress={handleClose}
            style={styles.iconBtn}
            accessibilityLabel="Đóng màn hình quét"
            disabled={isProcessing}
          >
            <AppIcon name="close" color="#FFFFFF" size={22} standalone />
          </TouchableOpacity>
          <View style={styles.headerTitleWrap}>
            <Text style={styles.headerTitle}>Quét giấy tờ y tế</Text>
            <Text style={styles.headerSub}>
              {hasPages ? `${pages.length}/${MAX_PAGES} trang · cùng một giấy tờ` : 'AI đọc và điền sẵn bệnh án'}
            </Text>
          </View>
          <View style={styles.iconBtnPlaceholder} />
        </View>

        {/* Loại giấy tờ: mặc định để AI tự nhận diện */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.docTypeScroll}
          contentContainerStyle={styles.docTypeRow}
        >
          {DOC_HINTS.map((d) => (
            <TouchableOpacity
              key={d.key}
              style={[styles.docTypeTab, documentType === d.key && styles.docTypeTabActive]}
              onPress={() => setDocumentType(d.key)}
              disabled={isProcessing}
            >
              <Text style={[styles.docTypeText, documentType === d.key && styles.docTypeTextActive]}>
                {withIcons(d.label)}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {isProcessing ? (
          /* Đang gửi AI */
          <View style={styles.processingWrap}>
            <View style={styles.processingCard}>
              {selectedPage ? <Image source={{ uri: pages[0]?.uri }} style={styles.previewThumbnail} /> : null}
              <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: spacing.sm }} />
              <Text style={styles.processingTitle}>
                {pages.length > 1 ? `Đang đọc ${pages.length} trang...` : 'Đang đọc giấy tờ...'}
              </Text>
              <Text style={styles.processingSub}>
                AI đang nhận diện loại giấy tờ và đọc chẩn đoán, thuốc, chỉ số xét nghiệm, ngày hẹn... Thường mất
                {pages.length > 1 ? ' 20–60 giây' : ' 10–30 giây'}.
              </Text>
              <TouchableOpacity style={styles.cancelBtn} onPress={handleCancelProcessing} activeOpacity={0.8}>
                <Text style={styles.cancelBtnText}>Huỷ</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : hasPages ? (
          /* Xem lại các trang đã chụp */
          <>
            <View style={styles.previewArea}>
              <Image source={{ uri: selectedPage.uri }} style={styles.previewImage} resizeMode="contain" />
              <View style={styles.pageBadge}>
                <Text style={styles.pageBadgeText}>
                  Trang {selectedIndex + 1}/{pages.length}
                </Text>
              </View>
              {pages.length > 1 ? (
                <View style={styles.reorderRow}>
                  <TouchableOpacity
                    style={[styles.reorderBtn, selectedIndex === 0 && styles.reorderBtnDisabled]}
                    onPress={() => movePage(selectedIndex, -1)}
                    disabled={selectedIndex === 0}
                    accessibilityLabel="Chuyển trang này lên trước"
                  >
                    <AppIcon name="chevron-left" color="#FFFFFF" size={18} standalone />
                    <Text style={styles.reorderText}>Lên trước</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.reorderBtn, selectedIndex === pages.length - 1 && styles.reorderBtnDisabled]}
                    onPress={() => movePage(selectedIndex, 1)}
                    disabled={selectedIndex === pages.length - 1}
                    accessibilityLabel="Chuyển trang này ra sau"
                  >
                    <Text style={styles.reorderText}>Ra sau</Text>
                    <AppIcon name="chevron-right" color="#FFFFFF" size={18} standalone />
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>

            {/* Dải ảnh các trang: chiều cao cố định để không đẩy thanh thao tác ra khỏi màn hình */}
            <View style={styles.stripWrap}>
              <ScrollView
                ref={pagesStripRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.stripScroll}
                contentContainerStyle={styles.pagesRow}
              >
                {pages.map((pg, idx) => (
                  <TouchableOpacity
                    key={`${idx}-${pg.uri.length}-${pg.uri.slice(-12)}`}
                    style={styles.pageThumbWrap}
                    onPress={() => setSelectedIndex(idx)}
                    activeOpacity={0.8}
                    accessibilityLabel={`Xem trang ${idx + 1}`}
                  >
                    <Image
                      source={{ uri: pg.uri }}
                      style={[styles.pageThumb, idx === selectedIndex && styles.pageThumbActive]}
                    />
                    <Text style={[styles.pageThumbLabel, idx === selectedIndex && styles.pageThumbLabelActive]}>
                      Trang {idx + 1}
                    </Text>
                    <TouchableOpacity
                      style={styles.pageRemoveBtn}
                      onPress={() => removePage(idx)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      accessibilityLabel={`Bỏ trang ${idx + 1}`}
                    >
                      <AppIcon name="close" color="#FFFFFF" size={13} standalone />
                    </TouchableOpacity>
                  </TouchableOpacity>
                ))}
                {remaining > 0 ? (
                  <TouchableOpacity
                    style={styles.addPageTile}
                    onPress={handleCameraCapture}
                    activeOpacity={0.8}
                    accessibilityLabel="Chụp thêm trang"
                  >
                    <AppIcon name="plus" color={colors.primary} size={22} standalone />
                    <Text style={styles.addPageTileText}>Thêm trang</Text>
                  </TouchableOpacity>
                ) : null}
              </ScrollView>
            </View>

            {/* Thanh thao tác cố định ở đáy */}
            <View style={styles.actionBar}>
              <View style={styles.secondaryRow}>
                <TouchableOpacity
                  style={[styles.secondaryBtn, remaining <= 0 && styles.secondaryBtnDisabled]}
                  onPress={handleCameraCapture}
                  disabled={remaining <= 0 || busyPicking}
                  activeOpacity={0.8}
                >
                  <AppIcon name="camera-outline" color="#FFFFFF" size={18} standalone />
                  <Text style={styles.secondaryBtnText}>Chụp thêm trang</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.secondaryBtn, remaining <= 0 && styles.secondaryBtnDisabled]}
                  onPress={handleGalleryPick}
                  disabled={remaining <= 0 || busyPicking}
                  activeOpacity={0.8}
                >
                  <AppIcon name="image-multiple-outline" color="#FFFFFF" size={18} standalone />
                  <Text style={styles.secondaryBtnText}>Thêm từ thư viện</Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity style={styles.primaryBtn} onPress={handleAnalyzePages} activeOpacity={0.85}>
                <AppIcon name="text-recognition" color="#FFFFFF" size={20} standalone />
                <Text style={styles.primaryBtnText}>
                  {pages.length > 1 ? `Nhận diện ${pages.length} trang bằng AI` : 'Nhận diện bằng AI'}
                </Text>
              </TouchableOpacity>
              <Text style={styles.actionHint}>
                {remaining > 0
                  ? `Giấy tờ còn trang sau? Chụp thêm (tối đa ${MAX_PAGES} trang). Chạm ảnh nhỏ để xem lại, × để bỏ.`
                  : `Đã đủ ${MAX_PAGES} trang. Bỏ bớt trang nếu cần chụp lại.`}
              </Text>
            </View>
          </>
        ) : (
          /* Chưa có trang nào */
          <>
            <View style={styles.emptyArea}>
              <View style={styles.documentFrame}>
                <View style={[styles.corner, styles.cornerTL]} />
                <View style={[styles.corner, styles.cornerTR]} />
                <View style={[styles.corner, styles.cornerBL]} />
                <View style={[styles.corner, styles.cornerBR]} />
                <View style={styles.docPreviewPlaceholder}>
                  <View style={styles.docLineHeader} />
                  <View style={styles.docLine} />
                  <View style={styles.docLine} />
                  <View style={[styles.docLine, { width: '60%' }]} />
                  <View style={[styles.docLine, { marginTop: spacing.md }]} />
                  <View style={[styles.docLine, { width: '80%' }]} />
                </View>
                <Text style={styles.guideText}>Chụp {guide} rõ chữ, đủ 4 góc, không bị lóa</Text>
              </View>
              <Text style={styles.tipText}>
                Giấy tờ nhiều trang (khám định kỳ, xét nghiệm): chụp lần lượt từng trang, AI sẽ đọc gộp một lần.
              </Text>
            </View>

            <View style={styles.actionBar}>
              <View style={styles.bottomControls}>
                <TouchableOpacity style={styles.sideBtn} onPress={handleGalleryPick} activeOpacity={0.7}>
                  <AppIcon name="image-multiple-outline" color="#E2E8F0" size={26} standalone />
                  <Text style={styles.sideLabel}>Thư viện</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.shutterButton}
                  onPress={handleCameraCapture}
                  activeOpacity={0.8}
                  accessibilityLabel="Chụp trang 1"
                >
                  <View style={styles.shutterInner}>
                    <AppIcon name="camera" color="#FFFFFF" size={26} standalone />
                  </View>
                </TouchableOpacity>
                <TouchableOpacity style={styles.sideBtn} onPress={handleSimulatedDemo} activeOpacity={0.7}>
                  <AppIcon name="star-four-points-outline" color="#E2E8F0" size={26} standalone />
                  <Text style={styles.sideLabel}>Dùng mẫu thử</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.actionHint}>Bấm nút tròn để chụp, hoặc chọn một/nhiều ảnh từ thư viện</Text>
            </View>
          </>
        )}
      </View>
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
  iconBtnPlaceholder: {
    width: 40,
  },
  headerTitleWrap: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    ...typography.h2,
    color: '#FFFFFF',
    fontSize: 18,
  },
  headerSub: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 2,
  },
  docTypeScroll: {
    flexGrow: 0,
    flexShrink: 0,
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
    paddingHorizontal: 12,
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

  // Xem lại trang
  previewArea: {
    flex: 1,
    minHeight: 160,
    marginHorizontal: spacing.md,
    marginTop: spacing.xs,
    borderRadius: borderRadius.lg,
    backgroundColor: '#1E293B',
    overflow: 'hidden',
  },
  previewImage: {
    flex: 1,
    width: '100%',
  },
  pageBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  pageBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  reorderRow: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  reorderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
  },
  reorderBtnDisabled: {
    opacity: 0.35,
  },
  reorderText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  stripWrap: {
    height: 104,
    flexShrink: 0,
    marginTop: spacing.sm,
  },
  stripScroll: {
    flexGrow: 0,
  },
  pagesRow: {
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: spacing.md,
    paddingTop: 8,
  },
  pageThumbWrap: {
    alignItems: 'center',
  },
  pageThumb: {
    width: 58,
    height: 74,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#334155',
    backgroundColor: '#1E293B',
  },
  pageThumbActive: {
    borderColor: colors.primary,
    borderWidth: 2.5,
  },
  pageThumbLabel: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 3,
  },
  pageThumbLabelActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  pageRemoveBtn: {
    position: 'absolute',
    top: -7,
    right: -7,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#0F172A',
  },
  addPageTile: {
    width: 58,
    height: 74,
    marginBottom: 17,
    borderRadius: 8,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPageTileText: {
    color: colors.primary,
    fontSize: 10.5,
    fontWeight: '700',
    marginTop: 2,
    textAlign: 'center',
  },

  // Thanh thao tác
  actionBar: {
    flexShrink: 0,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
    backgroundColor: '#0F172A',
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#1E293B',
  },
  secondaryBtnDisabled: {
    opacity: 0.4,
  },
  secondaryBtnText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 13.5,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: borderRadius.md,
    paddingVertical: 14,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 16,
  },
  actionHint: {
    color: '#94A3B8',
    fontSize: 11.5,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 16,
  },

  // Chưa có trang
  emptyArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
  },
  documentFrame: {
    width: '85%',
    flex: 1,
    maxHeight: 420,
    minHeight: 160,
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
  cornerTL: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 10 },
  cornerTR: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 10 },
  cornerBL: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 10 },
  cornerBR: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 10 },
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
  tipText: {
    color: '#94A3B8',
    fontSize: 12,
    textAlign: 'center',
    marginTop: spacing.md,
    marginHorizontal: spacing.xl,
    lineHeight: 17,
  },
  bottomControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  sideBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 84,
    gap: 4,
  },
  sideLabel: {
    color: '#CBD5E1',
    fontSize: 11.5,
    textAlign: 'center',
  },
  shutterButton: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Đang xử lý
  processingWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  processingCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.xl,
    marginHorizontal: spacing.lg,
    alignItems: 'center',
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
    width: 110,
    height: 130,
    borderRadius: borderRadius.lg,
    borderWidth: 2,
    borderColor: colors.primary,
    marginBottom: spacing.xs,
    resizeMode: 'cover',
  },
  cancelBtn: {
    marginTop: spacing.lg,
    paddingHorizontal: spacing.xl,
    paddingVertical: 10,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cancelBtnText: {
    color: colors.textSecondary,
    fontWeight: '700',
    fontSize: 14,
  },
});
