import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  TouchableOpacity,
  TextInput,
  Modal,
  ScrollView,
  Image,
  ActivityIndicator,
  TouchableWithoutFeedback,
} from 'react-native';
import { Header } from '../../components/common/Header';
import { LoadingState, EmptyState } from '../../components/common/LoadingState';
import { MemberSelectorBar } from '../../components/common/MemberSelectorBar';
import { AddMedicalRecordModal } from './AddMedicalRecordModal';
import { MedicalDocumentCameraModal } from '../../components/common/MedicalDocumentCameraModal';
import { FamilyModal } from '../family/FamilyModal';
import { useFamily } from '../../context/FamilyContext';
import { useToast } from '../../context/ToastContext';
import { useSeniorMode } from '../../context/SeniorModeContext';
import { useNotifications } from '../../context/NotificationContext';
import { Button } from '../../components/common/Button';
import { recordsService } from '../../api/records.service';
import { MedicalRecord, OCRResultData, RecordType } from '../../types';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import { parseDocumentImages } from '../../utils/cameraHelper';

export const MedicalRecordsScreen: React.FC = () => {
  const { activeMember, canOperateActiveMember } = useFamily();
  const { showSuccess, showError } = useToast();
  const { scaleFont } = useSeniorMode();
  const { refreshNotifications } = useNotifications();
  const [records, setRecords] = useState<MedicalRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [showFamilyModal, setShowFamilyModal] = useState(false);
  const [ocrExtractedData, setOcrExtractedData] = useState<OCRResultData | null>(null);
  const [previewImageUri, setPreviewImageUri] = useState<string | null>(null);

  // 3-dots menu & action states
  const [selectedRecordForAction, setSelectedRecordForAction] = useState<MedicalRecord | null>(null);
  const [showActionModal, setShowActionModal] = useState(false);
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState<MedicalRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRecordType, setSelectedRecordType] = useState<'all' | RecordType>('all');
  const [showFilterModal, setShowFilterModal] = useState(false);

  // Phân trang danh sách bệnh án: hiển thị 10 cái đầu tiên, vuốt xuống tải tiếp 10 cái
  const PAGE_SIZE = 10;
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [loadingMore, setLoadingMore] = useState(false);

  // Reset về 10 khi đổi thành viên, tìm kiếm hoặc bộ lọc loại hồ sơ
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [activeMember?.memberId, searchQuery, selectedRecordType]);

  const fetchRecords = useCallback(async () => {
    if (!activeMember?.memberId) return;
    setLoading(true);
    try {
      const data = await recordsService.getMemberRecords(activeMember.memberId);
      setRecords(Array.isArray(data) ? data : []);
    } catch (e: any) {
      console.warn('Lỗi lấy danh sách hồ sơ khám:', e);
      showError(e?.response?.data?.message || 'Không thể tải danh sách hồ sơ khám.');
    } finally {
      setLoading(false);
    }
  }, [activeMember, showError]);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  const onRefresh = async () => {
    setRefreshing(true);
    setVisibleCount(PAGE_SIZE);
    await fetchRecords();
    setRefreshing(false);
  };

  const handleDeleteRecord = async () => {
    if (!selectedRecordForAction) return;
    setDeleting(true);
    try {
      await recordsService.deleteMedicalRecord(selectedRecordForAction.id);
      showSuccess('Đã xóa hồ sơ khám bệnh thành công!');
      setShowDeleteConfirmModal(false);
      setSelectedRecordForAction(null);
      fetchRecords();
    } catch (e: any) {
      showError(e?.response?.data?.message || 'Không thể xóa hồ sơ khám bệnh.');
    } finally {
      setDeleting(false);
    }
  };

  // Called when phone camera snaps document and AI OCR extracts JSON
  const handleCameraScanCompleted = (ocrData: OCRResultData) => {
    setOcrExtractedData(ocrData);
    setShowAddModal(true);
  };

  // Helper function to normalize record_type from various stored values (code, Vietnamese string, reason, etc.)
  const normalizeRecordType = (typeStr?: string, reason?: string, diagnosis?: string): RecordType => {
    if (!typeStr) return 'new_exam';
    const s = `${typeStr} ${reason || ''} ${diagnosis || ''}`.toLowerCase().trim();
    if (s.includes('vaccin') || s.includes('tiêm') || s.includes('tiem')) {
      return 'vaccination';
    }
    if (s.includes('xét nghiệm') || s.includes('xet_nghiem') || s.includes('lab_test') || s.includes('cận lâm sàng')) {
      return 'lab_test';
    }
    if (s.includes('định kỳ') || s.includes('dinh_ky') || s.includes('periodic') || s.includes('tổng quát') || s.includes('tong_quat')) {
      return 'periodic_exam';
    }
    if (s.includes('tái khám') || s.includes('tai_kham') || s.includes('re_exam') || s.includes('tai-kham')) {
      return 're_exam';
    }
    return 'new_exam';
  };

  // Filter records by keyword search & record type
  const filteredRecords = records.filter((r) => {
    // 1. Record type filter with normalization
    const rType = normalizeRecordType(
      r.record_type || r.recordType,
      r.reason_for_visit || r.reasonForVisit,
      r.preliminary_diagnosis || r.preliminaryDiagnosis
    );
    if (selectedRecordType !== 'all' && rType !== selectedRecordType) {
      return false;
    }

    // 2. Keyword search
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const facility = (r.medical_facility || r.medicalFacility || '').toLowerCase();
    const reason = (r.reason_for_visit || r.reasonForVisit || '').toLowerCase();
    const diagnosis = (r.preliminary_diagnosis || r.preliminaryDiagnosis || '').toLowerCase();
    return facility.includes(q) || reason.includes(q) || diagnosis.includes(q);
  });

  const formatExamDateTime = (examDateStr?: string, createdAtStr?: string) => {
    const str = examDateStr || createdAtStr || '';
    if (!str) return '';

    if (/^\d{4}-\d{2}-\d{2}$/.test(str.trim())) {
      const [y, m, d] = str.trim().split('-');
      if (createdAtStr) {
        const createdDate = new Date(createdAtStr);
        if (!isNaN(createdDate.getTime())) {
          const hh = String(createdDate.getHours()).padStart(2, '0');
          const mm = String(createdDate.getMinutes()).padStart(2, '0');
          return `${hh}:${mm} ${d}/${m}/${y}`;
        }
      }
      return `08:00 ${d}/${m}/${y}`;
    }

    const parsed = new Date(str);
    if (isNaN(parsed.getTime())) {
      return str;
    }

    const d = String(parsed.getDate()).padStart(2, '0');
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const y = parsed.getFullYear();
    const hh = String(parsed.getHours()).padStart(2, '0');
    const mm = String(parsed.getMinutes()).padStart(2, '0');

    if (hh === '00' && mm === '00' && createdAtStr) {
      const createdDate = new Date(createdAtStr);
      if (!isNaN(createdDate.getTime())) {
        const cHH = String(createdDate.getHours()).padStart(2, '0');
        const cMM = String(createdDate.getMinutes()).padStart(2, '0');
        return `${cHH}:${cMM} ${d}/${m}/${y}`;
      }
    }

    return `${hh}:${mm} ${d}/${m}/${y}`;
  };

  const renderTimelineItem = ({ item, index }: { item: MedicalRecord; index: number }) => {
    const examDate = item.examination_date || item.examinationDate || '';
    const createdAt = item.created_at || (item as any).createdAt || '';
    const formattedDate = formatExamDateTime(examDate, createdAt);
    const facility = item.medical_facility || item.medicalFacility || '';
    const reason = item.reason_for_visit || item.reasonForVisit || '';
    const diagnosis = item.preliminary_diagnosis || item.preliminaryDiagnosis || '';
    const conclusion = item.doctor_conclusion || item.doctorConclusion || '';
    const prescriptions = item.prescriptions || [];
    const recordType = normalizeRecordType(
      item.record_type || item.recordType,
      item.reason_for_visit || item.reasonForVisit,
      item.preliminary_diagnosis || item.preliminaryDiagnosis
    );
    const typeLabel =
      recordType === 're_exam'
        ? '🔄 Tái khám'
        : recordType === 'periodic_exam'
          ? '📅 Khám định kỳ'
          : recordType === 'vaccination'
            ? '💉 Tiêm chủng'
            : recordType === 'lab_test'
              ? '🧪 Xét nghiệm'
              : '🩺 Khám mới';

    const rawDocs = item.document_images || item.documentImages || item.document_image_url || item.documentImageUrl;
    const documentImgs = parseDocumentImages(rawDocs);

    return (
      <View style={styles.timelineRow}>
        <View style={styles.timelineLeft}>
          <View style={styles.timelineDot} />
          {index < filteredRecords.length - 1 ? <View style={styles.timelineLine} /> : null}
        </View>

        <TouchableOpacity
          style={styles.timelineCard}
          activeOpacity={0.8}
          onPress={() => {
            setEditingRecord(item);
            setShowAddModal(true);
          }}
        >
          <View style={styles.cardHeader}>
            <View style={styles.facilityRow}>
              <Text style={styles.facilityIcon}>🏥</Text>
              <Text style={styles.facilityName} numberOfLines={1}>{facility} </Text>
            </View>
            <View style={styles.headerBadgesRow}>
              <Text style={styles.typeBadge}>{typeLabel}</Text>
              {canOperateActiveMember && (
                <TouchableOpacity
                  style={styles.moreOptionsBtn}
                  onPress={(e) => {
                    e?.stopPropagation?.();
                    setSelectedRecordForAction(item);
                    setShowActionModal(true);
                  }}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Text style={styles.moreOptionsText}>⋮</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {formattedDate ? (
            <View style={styles.timeSubRow}>
              <Text style={styles.dateBadgeText}>{formattedDate}</Text>
            </View>
          ) : null}

          <Text style={styles.reasonText}>
            {recordType === 're_exam'
              ? 'Lý do tái khám: '
              : recordType === 'periodic_exam'
                ? 'Nội dung khám: '
                : recordType === 'vaccination'
                  ? 'Vắc-xin / Mũi tiêm: '
                  : recordType === 'lab_test'
                    ? 'Tên xét nghiệm: '
                    : 'Lý do khám: '}
            <Text style={styles.textBold}>{reason}</Text>
          </Text>

          {diagnosis ? (
            <View style={styles.diagnosisBox}>
              <Text style={styles.diagnosisTitle}>
                {recordType === 're_exam'
                  ? 'Đáp ứng điều trị:'
                  : recordType === 'periodic_exam'
                    ? 'Kết quả xét nghiệm / Chẩn đoán:'
                    : recordType === 'vaccination'
                      ? 'Phản ứng sau tiêm:'
                      : recordType === 'lab_test'
                        ? 'Kết quả chỉ số:'
                        : 'Chẩn đoán:'}
              </Text>
              <Text style={styles.diagnosisContent}>{diagnosis}</Text>
            </View>
          ) : null}

          {conclusion ? (
            <Text style={styles.conclusionText}>
              👨‍⚕️{' '}
              {recordType === 're_exam'
                ? 'Kết luận & Hướng điều trị: '
                : recordType === 'periodic_exam'
                  ? 'Lời khuyên bác sĩ: '
                  : recordType === 'vaccination'
                    ? 'Dặn dò theo dõi: '
                    : 'Kết luận bác sĩ: '}
              {conclusion}
            </Text>
          ) : null}

          {documentImgs.length > 0 ? (
            <View style={styles.attachedImagesContainer}>
              <Text style={styles.attachedImagesTitle}>📎 Ảnh đính kèm ({documentImgs.length}) - Chạm để xem:</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.attachedImagesScroll}>
                {documentImgs.map((imgUri, imgIdx) => (
                  <TouchableOpacity
                    key={imgIdx}
                    onPress={() => setPreviewImageUri(imgUri)}
                    activeOpacity={0.8}
                  >
                    <Image source={{ uri: imgUri }} style={styles.attachedImageThumb} />
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {prescriptions.length > 0 && prescriptions[0].medications ? (
            <View style={styles.prescriptionBox}>
              <Text style={styles.prescTitle}>💊 Đơn thuốc điều trị:</Text>
              {prescriptions[0].medications.map((med: any, mIdx: number) => (
                <View key={mIdx} style={styles.medRow}>
                  <Text style={styles.medName}>• {med.name} ({med.dosage})</Text>
                  <Text style={styles.medFreq}>{med.frequency}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {/* Phần Chi phí khám & dịch vụ */}
          {(() => {
            const expList = item.expenses && item.expenses.length > 0
              ? item.expenses
              : (item.expense ? [item.expense] : []);
            if (expList.length === 0) return null;

            let calculatedTotal = 0;
            let totalInsurance = 0;
            expList.forEach((e: any) => {
              const amt = Number(e.total_amount ?? e.amount ?? 0);
              const cFee = Number(e.consultation_fee ?? 0);
              const lFee = Number(e.lab_test_fee ?? 0);
              const mFee = Number(e.medicine_fee ?? 0);
              const ins = Number(e.insurance_covered ?? 0);
              totalInsurance += ins;
              calculatedTotal += amt > 0 ? amt : (cFee + lFee + mFee);
            });

            if (calculatedTotal <= 0 && totalInsurance <= 0) return null;

            return (
              <View style={styles.expenseCardSection}>
                <View style={styles.expenseHeaderRow}>
                  <Text style={styles.expenseTitleText}>💵 Chi phí viện phí & dịch vụ:</Text>
                  <Text style={styles.expenseTotalText}>
                    {calculatedTotal > 0 ? `${calculatedTotal.toLocaleString('vi-VN')} VNĐ` : 'Miễn phí'}
                  </Text>
                </View>

                <View style={styles.expenseBreakdownList}>
                  {expList.map((e: any, idx: number) => {
                    const eAmt = Number(e.total_amount ?? e.amount ?? 0);
                    const eCat = e.category || 'Chi phí y tế';
                    const eIns = Number(e.insurance_covered ?? 0);
                    return (
                      <View key={idx} style={{ marginBottom: 4 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                          <Text style={styles.expenseItemText}>• {eCat}:</Text>
                          <Text style={[styles.expenseItemText, { fontWeight: '700', color: '#111827' }]}>
                            {eAmt > 0 ? `${eAmt.toLocaleString('vi-VN')} VNĐ` : '0 VNĐ'}
                          </Text>
                        </View>
                        {eIns > 0 ? (
                          <Text style={styles.expenseInsuranceText}>
                            🛡️ BHYT chi trả: -{eIns.toLocaleString('vi-VN')} VNĐ
                          </Text>
                        ) : null}
                        {e.notes ? (
                          <Text style={styles.expenseNotesText}>📌 Ghi chú: {e.notes}</Text>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              </View>
            );
          })()}
        </TouchableOpacity>
      </View>
    );
  };

  // Danh sách hiển thị phân trang 10 cái đầu tiên
  const displayedRecords = useMemo(() => {
    return filteredRecords.slice(0, visibleCount);
  }, [filteredRecords, visibleCount]);

  const handleLoadMore = () => {
    if (loadingMore) return;
    if (visibleCount < filteredRecords.length) {
      setLoadingMore(true);
      setTimeout(() => {
        setVisibleCount((prev) => prev + PAGE_SIZE);
        setLoadingMore(false);
      }, 250);
    }
  };

  const renderListFooter = () => {
    if (loadingMore) {
      return (
        <View style={styles.loadMoreContainer}>
          <ActivityIndicator size="small" color="#129477" />
          <Text style={styles.loadMoreText}>Đang tải tiếp 10 hồ sơ...</Text>
        </View>
      );
    }
    if (filteredRecords.length > PAGE_SIZE && visibleCount < filteredRecords.length) {
      return (
        <TouchableOpacity
          style={styles.loadMoreBtn}
          onPress={handleLoadMore}
          activeOpacity={0.7}
        >
          <Text style={styles.loadMoreBtnText}>
            Vuốt hoặc chạm để tải tiếp 10 hồ sơ ({filteredRecords.length - visibleCount} còn lại)
          </Text>
        </TouchableOpacity>
      );
    }
    if (filteredRecords.length > PAGE_SIZE && visibleCount >= filteredRecords.length) {
      return (
        <View style={styles.endOfListContainer}>
          <Text style={styles.endOfListText}>
            ✓ Đã hiển thị đầy đủ {filteredRecords.length} hồ sơ bệnh án
          </Text>
        </View>
      );
    }
    return null;
  };

  return (
    <View style={styles.container}>
      <Header
        title="Hồ sơ Bệnh án"
        subtitle="Lịch sử khám bệnh & Trích xuất AI"
        showMemberSelector
        onMemberSelectorPress={() => setShowFamilyModal(true)}
        rightAction={
          canOperateActiveMember ? (
            <TouchableOpacity style={styles.addIconBtn} onPress={() => setShowAddModal(true)}>
              <Text style={styles.addIconText}>+</Text>
            </TouchableOpacity>
          ) : undefined
        }
      />

      <View style={styles.body}>
        {/* Thanh chọn nhanh thành viên gia đình */}
        <MemberSelectorBar style={{ marginBottom: spacing.xs }} />

        {/* Thông báo chế độ chỉ xem khi không có quyền thao tác */}
        {!canOperateActiveMember && (
          <View style={styles.readOnlyBanner}>
            <Text style={styles.readOnlyBannerText}>
              👁️ Chế độ chỉ xem: Bạn chỉ có quyền xem hồ sơ bệnh án của thành viên này.
            </Text>
          </View>
        )}

        {/* Top Control Bar: AI OCR Scan */}
        {canOperateActiveMember && (
          <View style={styles.topControlRow}>
            <TouchableOpacity style={styles.ocrBtn} onPress={() => setShowCameraModal(true)}>
              <Text style={styles.ocrBtnIcon}>📸</Text>
              <Text style={styles.ocrBtnText}>Chụp ảnh bệnh án (AI OCR)</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Search & Filter Row */}
        <View style={styles.searchFilterRow}>
          <View style={styles.searchBox}>
            <Text style={styles.searchIcon}>🔍</Text>
            <TextInput
              style={styles.searchInput}
              placeholder="Tìm theo bệnh viện, lý do, chẩn đoán..."
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery ? (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Text style={styles.clearIcon}>✕</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <TouchableOpacity
            style={[
              styles.filterBtn,
              selectedRecordType !== 'all' && styles.filterBtnActive,
            ]}
            onPress={() => setShowFilterModal(true)}
            activeOpacity={0.8}
          >
            <Text style={styles.filterBtnIcon}>🌪️</Text>
            <Text
              style={[
                styles.filterBtnText,
                selectedRecordType !== 'all' && styles.filterBtnTextActive,
              ]}
            >
              {selectedRecordType === 'all'
                ? 'Lọc'
                : selectedRecordType === 'new_exam'
                  ? 'Khám mới'
                  : selectedRecordType === 're_exam'
                    ? 'Tái khám'
                    : selectedRecordType === 'periodic_exam'
                      ? 'Khám định kỳ'
                      : selectedRecordType === 'vaccination'
                        ? 'Tiêm chủng'
                        : 'Xét nghiệm'}
            </Text>
          </TouchableOpacity>
        </View>

        {selectedRecordType !== 'all' && (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm, paddingHorizontal: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#E0F2FE', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 16, borderWidth: 1, borderColor: '#BAE6FD' }}>
              <Text style={{ fontSize: 12, color: '#0369A1', fontWeight: '600' }}>
                Đang lọc: {selectedRecordType === 'new_exam' ? 'Khám mới' : selectedRecordType === 're_exam' ? 'Tái khám' : selectedRecordType === 'periodic_exam' ? 'Khám định kỳ' : selectedRecordType === 'vaccination' ? 'Tiêm chủng' : 'Xét nghiệm'} ({filteredRecords.length})
              </Text>
              <TouchableOpacity onPress={() => setSelectedRecordType('all')} style={{ marginLeft: 6 }} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Text style={{ fontSize: 13, color: '#0369A1', fontWeight: 'bold' }}>✕</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {loading && !refreshing ? (
          <LoadingState message="Đang tải danh sách hồ sơ khám..." />
        ) : filteredRecords.length === 0 ? (
          <EmptyState
            title={searchQuery || selectedRecordType !== 'all' ? "Không tìm thấy hồ sơ" : "Chưa có hồ sơ khám bệnh"}
            description={
              searchQuery || selectedRecordType !== 'all'
                ? `Không có hồ sơ nào phù hợp với bộ lọc hiện tại. Nhấn nút bên dưới để quay lại xem tất cả.`
                : "Chụp ảnh sổ khám/đơn thuốc để AI tự động nhận diện và lưu hồ sơ."
            }
            actionTitle={
              searchQuery || selectedRecordType !== 'all'
                ? "✕ Bỏ bộ lọc (Xem tất cả)"
                : canOperateActiveMember
                ? "📸 Chụp ảnh bệnh án"
                : undefined
            }
            onAction={
              searchQuery || selectedRecordType !== 'all'
                ? () => {
                    setSelectedRecordType('all');
                    setSearchQuery('');
                  }
                : canOperateActiveMember
                ? () => setShowCameraModal(true)
                : undefined
            }
          />
        ) : (
          <FlatList
            data={displayedRecords}
            keyExtractor={(item) => item.id}
            renderItem={renderTimelineItem}
            contentContainerStyle={styles.listContent}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
            onEndReached={handleLoadMore}
            onEndReachedThreshold={0.3}
            ListFooterComponent={renderListFooter}
          />
        )}
      </View>

      <MedicalDocumentCameraModal
        visible={showCameraModal}
        onClose={() => setShowCameraModal(false)}
        onScanCompleted={handleCameraScanCompleted}
      />

      <AddMedicalRecordModal
        visible={showAddModal}
        initialData={ocrExtractedData}
        editingRecord={editingRecord}
        onClose={() => {
          setShowAddModal(false);
          setOcrExtractedData(null);
          setEditingRecord(null);
        }}
        onSuccess={() => {
          setOcrExtractedData(null);
          setEditingRecord(null);
          fetchRecords();
          refreshNotifications();
        }}
      />
      <FamilyModal visible={showFamilyModal} onClose={() => setShowFamilyModal(false)} />

      {/* Action Menu Modal (3 dots options: Sửa / Xóa) */}
      <Modal visible={showActionModal} transparent animationType="fade" onRequestClose={() => setShowActionModal(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowActionModal(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.actionModalCard}>
              <Text style={styles.actionModalTitle}>Tùy chọn hồ sơ khám</Text>

              <TouchableOpacity
                style={styles.actionModalRow}
                onPress={() => {
                  setEditingRecord(selectedRecordForAction);
                  setShowActionModal(false);
                  setShowAddModal(true);
                }}
              >
                <Text style={styles.actionModalIcon}>✏️</Text>
                <Text style={styles.actionModalText}>Chỉnh sửa hồ sơ khám</Text>
              </TouchableOpacity>

              <View style={styles.actionHairline} />

              <TouchableOpacity
                style={styles.actionModalRow}
                onPress={() => {
                  setShowActionModal(false);
                  setShowDeleteConfirmModal(true);
                }}
              >
                <Text style={styles.actionModalIcon}>🗑️</Text>
                <Text style={[styles.actionModalText, { color: colors.error }]}>Xóa hồ sơ khám</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.actionCancelBtn} onPress={() => setShowActionModal(false)}>
                <Text style={styles.actionCancelText}>Hủy</Text>
              </TouchableOpacity>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      {/* Confirmation Modal for Delete Record */}
      <Modal visible={showDeleteConfirmModal} transparent animationType="fade" onRequestClose={() => setShowDeleteConfirmModal(false)}>
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowDeleteConfirmModal(false)}
        >
          <TouchableWithoutFeedback>
            <View style={[styles.deleteConfirmCard, shadows.medium]}>
              <Text style={styles.deleteIcon}>🗑️</Text>
              <Text style={styles.deleteTitle}>Xóa hồ sơ khám bệnh</Text>
              <Text style={styles.deleteSub}>
                Bạn có chắc chắn muốn xóa hồ sơ khám tại "{selectedRecordForAction?.medical_facility || selectedRecordForAction?.medicalFacility}" không? Hành động này không thể hoàn tác.
              </Text>
              <View style={styles.deleteActions}>
                <Button
                  title="Hủy"
                  variant="outline"
                  onPress={() => setShowDeleteConfirmModal(false)}
                  style={{ flex: 1, marginRight: spacing.xs }}
                />
                <Button
                  title="Xóa hồ sơ"
                  loading={deleting}
                  onPress={handleDeleteRecord}
                  style={{ flex: 1, marginLeft: spacing.xs, backgroundColor: colors.error }}
                />
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      {/* Filter Modal by Record Type */}
      <Modal visible={showFilterModal} transparent animationType="fade" onRequestClose={() => setShowFilterModal(false)}>
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowFilterModal(false)}
        >
          <TouchableWithoutFeedback>
            <View style={styles.filterModalCard}>
            <Text style={styles.filterModalTitle}>Lọc theo loại khám</Text>

            <TouchableOpacity
              style={[styles.filterOptionRow, selectedRecordType === 'all' && styles.filterOptionRowActive]}
              onPress={() => {
                setSelectedRecordType('all');
                setShowFilterModal(false);
              }}
            >
              <Text style={styles.filterOptionIcon}>📋</Text>
              <Text style={[styles.filterOptionText, selectedRecordType === 'all' && styles.filterOptionTextActive]}>
                Tất cả loại khám
              </Text>
              {selectedRecordType === 'all' && <Text style={styles.checkmarkIcon}>✓</Text>}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.filterOptionRow, selectedRecordType === 'new_exam' && styles.filterOptionRowActive]}
              onPress={() => {
                setSelectedRecordType('new_exam');
                setShowFilterModal(false);
              }}
            >
              <Text style={styles.filterOptionIcon}>🩺</Text>
              <Text style={[styles.filterOptionText, selectedRecordType === 'new_exam' && styles.filterOptionTextActive]}>
                Khám mới
              </Text>
              {selectedRecordType === 'new_exam' && <Text style={styles.checkmarkIcon}>✓</Text>}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.filterOptionRow, selectedRecordType === 're_exam' && styles.filterOptionRowActive]}
              onPress={() => {
                setSelectedRecordType('re_exam');
                setShowFilterModal(false);
              }}
            >
              <Text style={styles.filterOptionIcon}>🔄</Text>
              <Text style={[styles.filterOptionText, selectedRecordType === 're_exam' && styles.filterOptionTextActive]}>
                Tái khám
              </Text>
              {selectedRecordType === 're_exam' && <Text style={styles.checkmarkIcon}>✓</Text>}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.filterOptionRow, selectedRecordType === 'periodic_exam' && styles.filterOptionRowActive]}
              onPress={() => {
                setSelectedRecordType('periodic_exam');
                setShowFilterModal(false);
              }}
            >
              <Text style={styles.filterOptionIcon}>📅</Text>
              <Text style={[styles.filterOptionText, selectedRecordType === 'periodic_exam' && styles.filterOptionTextActive]}>
                Khám định kỳ
              </Text>
              {selectedRecordType === 'periodic_exam' && <Text style={styles.checkmarkIcon}>✓</Text>}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.filterOptionRow, selectedRecordType === 'vaccination' && styles.filterOptionRowActive]}
              onPress={() => {
                setSelectedRecordType('vaccination');
                setShowFilterModal(false);
              }}
            >
              <Text style={styles.filterOptionIcon}>💉</Text>
              <Text style={[styles.filterOptionText, selectedRecordType === 'vaccination' && styles.filterOptionTextActive]}>
                Tiêm chủng
              </Text>
              {selectedRecordType === 'vaccination' && <Text style={styles.checkmarkIcon}>✓</Text>}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.filterOptionRow, selectedRecordType === 'lab_test' && styles.filterOptionRowActive]}
              onPress={() => {
                setSelectedRecordType('lab_test');
                setShowFilterModal(false);
              }}
            >
              <Text style={styles.filterOptionIcon}>🧪</Text>
              <Text style={[styles.filterOptionText, selectedRecordType === 'lab_test' && styles.filterOptionTextActive]}>
                Xét nghiệm
              </Text>
              {selectedRecordType === 'lab_test' && <Text style={styles.checkmarkIcon}>✓</Text>}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.closeFilterBtn}
              onPress={() => setShowFilterModal(false)}
            >
              <Text style={styles.closeFilterBtnText}>Đóng</Text>
            </TouchableOpacity>
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>

    {/* Modal xem ảnh bệnh án đầy đủ */}
    <Modal visible={Boolean(previewImageUri)} transparent animationType="fade" onRequestClose={() => setPreviewImageUri(null)}>
      <TouchableOpacity
        style={styles.imageViewerOverlay}
        activeOpacity={1}
        onPress={() => setPreviewImageUri(null)}
      >
        <TouchableOpacity
          style={styles.imageViewerCloseBtn}
          onPress={() => setPreviewImageUri(null)}
          hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
        >
          <Text style={styles.imageViewerCloseText}>✕ Đóng</Text>
        </TouchableOpacity>
        {previewImageUri ? (
          <TouchableWithoutFeedback>
            <Image
              source={{ uri: previewImageUri }}
              style={styles.imageViewerFull}
              resizeMode="contain"
            />
          </TouchableWithoutFeedback>
        ) : null}
      </TouchableOpacity>
    </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  body: {
    flex: 1,
    paddingHorizontal: spacing.md,
  },
  addIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addIconText: {
    color: colors.textInverted,
    fontSize: 22,
    fontWeight: '600',
    lineHeight: 24,
  },
  topControlRow: {
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  ocrBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.secondary,
    paddingVertical: spacing.xs + 4,
    borderRadius: borderRadius.lg,
    ...shadows.soft,
  },
  ocrBtnIcon: {
    fontSize: 18,
    marginRight: spacing.xs,
  },
  ocrBtnText: {
    ...typography.bodyBold,
    color: colors.textInverted,
  },
  searchFilterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: spacing.sm,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginRight: spacing.xs + 2,
  },
  searchIcon: {
    fontSize: 16,
    marginRight: spacing.xs,
  },
  searchInput: {
    flex: 1,
    height: 40,
    ...typography.bodyRegular,
    color: colors.textPrimary,
  },
  clearIcon: {
    fontSize: 16,
    color: colors.textSecondary,
    padding: spacing.xs,
  },
  filterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.sm + 2,
    height: 40,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterBtnActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  filterBtnIcon: {
    fontSize: 14,
    marginRight: 4,
  },
  filterBtnText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  filterBtnTextActive: {
    color: colors.primaryDark,
    fontWeight: '700',
  },
  listContent: {
    paddingVertical: spacing.sm,
  },
  timelineRow: {
    flexDirection: 'row',
    marginBottom: spacing.md,
  },
  timelineLeft: {
    width: 24,
    alignItems: 'center',
  },
  timelineDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.primary,
    marginTop: 18,
  },
  timelineLine: {
    flex: 1,
    width: 2,
    backgroundColor: colors.border,
    marginTop: 4,
  },
  timelineCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginLeft: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.soft,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  facilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: spacing.xs,
  },
  facilityIcon: {
    fontSize: 18,
    marginRight: 6,
  },
  facilityName: {
    ...typography.h3,
    color: colors.primaryDark,
    flexShrink: 1,
  },
  headerBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  timeSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs + 2,
  },
  timeSubIcon: {
    fontSize: 12,
    marginRight: 4,
    color: colors.textSecondary,
  },
  dateBadgeText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  typeBadge: {
    ...typography.caption,
    backgroundColor: colors.surfaceSecondary,
    color: colors.textSecondary,
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 2,
    borderRadius: borderRadius.sm,
    fontWeight: '600',
    marginRight: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dateBadge: {
    ...typography.caption,
    backgroundColor: colors.primaryLight,
    color: colors.primary,
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 2,
    borderRadius: borderRadius.sm,
    fontWeight: '600',
  },
  reasonText: {
    ...typography.bodyRegular,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  textBold: {
    color: colors.textPrimary,
    fontWeight: '600',
  },
  diagnosisBox: {
    backgroundColor: colors.statusWarningBg,
    padding: spacing.sm,
    borderRadius: borderRadius.md,
    marginVertical: spacing.xs,
  },
  diagnosisTitle: {
    ...typography.caption,
    color: colors.statusWarning,
    fontWeight: '700',
  },
  diagnosisContent: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  conclusionText: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  attachedImagesContainer: {
    marginTop: spacing.xs,
    paddingTop: spacing.xs,
  },
  attachedImagesTitle: {
    ...typography.caption,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 4,
  },
  attachedImagesScroll: {
    flexDirection: 'row',
  },
  attachedImageThumb: {
    width: 60,
    height: 60,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginRight: spacing.xs,
  },
  prescriptionBox: {
    marginTop: spacing.sm,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceSecondary,
  },
  prescTitle: {
    ...typography.caption,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 4,
  },
  medRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  medName: {
    ...typography.caption,
    color: colors.textPrimary,
  },
  medFreq: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.md,
  },
  filterModalCard: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    ...shadows.medium,
  },
  filterModalTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginBottom: spacing.md,
    textAlign: 'center',
  },
  filterOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.xs,
    backgroundColor: colors.surfaceSecondary,
  },
  filterOptionRowActive: {
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.primary + '40',
  },
  filterOptionIcon: {
    fontSize: 18,
    marginRight: spacing.xs + 2,
  },
  filterOptionText: {
    flex: 1,
    ...typography.bodyBold,
    color: colors.textSecondary,
  },
  filterOptionTextActive: {
    color: colors.primaryDark,
    fontWeight: '700',
  },
  checkmarkIcon: {
    fontSize: 16,
    color: colors.primary,
    fontWeight: '800',
  },
  closeFilterBtn: {
    marginTop: spacing.md,
    paddingVertical: spacing.xs + 4,
    alignItems: 'center',
    backgroundColor: colors.surfaceSecondary,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  closeFilterBtnText: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  moreOptionsBtn: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginLeft: 6,
  },
  moreOptionsText: {
    fontSize: 20,
    color: colors.textSecondary,
    fontWeight: '700',
    lineHeight: 22,
  },
  actionModalCard: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
  },
  actionModalTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginBottom: spacing.md,
    textAlign: 'center',
  },
  actionModalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm + 2,
  },
  actionModalIcon: {
    fontSize: 20,
    marginRight: spacing.sm,
  },
  actionModalText: {
    ...typography.bodyBold,
    color: colors.textPrimary,
    fontSize: 15,
  },
  actionHairline: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 4,
  },
  actionCancelBtn: {
    marginTop: spacing.md,
    paddingVertical: spacing.xs + 4,
    alignItems: 'center',
    borderRadius: borderRadius.md,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  actionCancelText: {
    ...typography.bodyBold,
    color: colors.textSecondary,
  },
  deleteConfirmCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    alignItems: 'center',
  },
  deleteIcon: {
    fontSize: 40,
    marginBottom: spacing.xs,
  },
  deleteTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
    textAlign: 'center',
  },
  deleteSub: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  deleteActions: {
    flexDirection: 'row',
    width: '100%',
  },
  // Expense section styles
  expenseCardSection: {
    marginTop: spacing.xs + 4,
    backgroundColor: '#F8FAFC',
    borderRadius: borderRadius.md,
    padding: spacing.xs + 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  expenseHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  expenseTitleText: {
    fontWeight: '700',
    color: colors.primary,
    fontSize: 13,
  },
  expenseTotalText: {
    fontWeight: '800',
    color: '#059669',
    fontSize: 14,
  },
  expenseBreakdownList: {
    marginTop: 4,
  },
  expenseItemText: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 18,
  },
  expenseInsuranceText: {
    fontSize: 12,
    color: '#2563EB',
    fontWeight: '600',
    marginTop: 2,
  },
  expenseNotesText: {
    fontSize: 12,
    color: colors.textSecondary,
    fontStyle: 'italic',
    marginTop: 2,
  },
  imageViewerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.92)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.md,
  },
  imageViewerCloseBtn: {
    position: 'absolute',
    top: 50,
    right: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    zIndex: 10,
  },
  imageViewerCloseText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  imageViewerFull: {
    width: '100%',
    height: '80%',
    borderRadius: borderRadius.md,
  },
  loadMoreContainer: {
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  loadMoreText: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
  },
  loadMoreBtn: {
    paddingVertical: 12,
    marginVertical: 12,
    marginHorizontal: 16,
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  loadMoreBtnText: {
    fontSize: 13,
    color: '#0F766E',
    fontWeight: '600',
  },
  endOfListContainer: {
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  endOfListText: {
    fontSize: 12,
    color: '#94A3B8',
    fontWeight: '500',
  },
  readOnlyBanner: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: spacing.xs,
  },
  readOnlyBannerText: {
    fontSize: 12,
    color: '#92400E',
    fontWeight: '600',
    textAlign: 'center',
  },
});
