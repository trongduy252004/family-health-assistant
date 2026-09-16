import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  TouchableOpacity,
  TextInput,
} from 'react-native';
import { Header } from '../../components/common/Header';
import { LoadingState, EmptyState } from '../../components/common/LoadingState';
import { MemberSelectorBar } from '../../components/common/MemberSelectorBar';
import { AddMedicalRecordModal } from './AddMedicalRecordModal';
import { MedicalDocumentCameraModal } from '../../components/common/MedicalDocumentCameraModal';
import { FamilyModal } from '../family/FamilyModal';
import { useFamily } from '../../context/FamilyContext';
import { recordsService } from '../../api/records.service';
import { MedicalRecord, OCRResultData } from '../../types';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';

export const MedicalRecordsScreen: React.FC = () => {
  const { activeMember } = useFamily();
  const [records, setRecords] = useState<MedicalRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [showFamilyModal, setShowFamilyModal] = useState(false);
  const [ocrExtractedData, setOcrExtractedData] = useState<OCRResultData | null>(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');

  const fetchRecords = useCallback(async () => {
    if (!activeMember?.memberId) return;
    setLoading(true);
    try {
      const data = await recordsService.getMemberRecords(activeMember.memberId);
      setRecords(data);
    } catch (e) {
      console.warn('Lỗi lấy danh sách hồ sơ khám:', e);
    } finally {
      setLoading(false);
    }
  }, [activeMember]);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchRecords();
    setRefreshing(false);
  };

  // Called when phone camera snaps document and AI OCR extracts JSON
  const handleCameraScanCompleted = (ocrData: OCRResultData) => {
    setOcrExtractedData(ocrData);
    setShowAddModal(true);
  };

  // Filter records by keyword search
  const filteredRecords = records.filter((r) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const facility = (r.medical_facility || r.medicalFacility || '').toLowerCase();
    const reason = (r.reason_for_visit || r.reasonForVisit || '').toLowerCase();
    const diagnosis = (r.preliminary_diagnosis || r.preliminaryDiagnosis || '').toLowerCase();
    return facility.includes(q) || reason.includes(q) || diagnosis.includes(q);
  });

  const renderTimelineItem = ({ item, index }: { item: MedicalRecord; index: number }) => {
    const examDate = item.examination_date || item.examinationDate || '';
    const facility = item.medical_facility || item.medicalFacility || '';
    const reason = item.reason_for_visit || item.reasonForVisit || '';
    const diagnosis = item.preliminary_diagnosis || item.preliminaryDiagnosis || '';
    const conclusion = item.doctor_conclusion || item.doctorConclusion || '';
    const prescriptions = item.prescriptions || [];

    return (
      <View style={styles.timelineRow}>
        <View style={styles.timelineLeft}>
          <View style={styles.timelineDot} />
          {index < filteredRecords.length - 1 ? <View style={styles.timelineLine} /> : null}
        </View>

        <View style={styles.timelineCard}>
          <View style={styles.cardHeader}>
            <Text style={styles.facilityName}>🏥 {facility}</Text>
            <Text style={styles.dateBadge}>{examDate}</Text>
          </View>

          <Text style={styles.reasonText}>Lý do khám: <Text style={styles.textBold}>{reason}</Text></Text>

          {diagnosis ? (
            <View style={styles.diagnosisBox}>
              <Text style={styles.diagnosisTitle}>Chẩn đoán:</Text>
              <Text style={styles.diagnosisContent}>{diagnosis}</Text>
            </View>
          ) : null}

          {conclusion ? (
            <Text style={styles.conclusionText}>👨‍⚕️ Kết luận bác sĩ: {conclusion}</Text>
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
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <Header
        title="Hồ sơ Bệnh án"
        subtitle="Lịch sử khám bệnh & Trích xuất AI"
        showMemberSelector
        onMemberSelectorPress={() => setShowFamilyModal(true)}
        rightAction={
          <TouchableOpacity style={styles.addIconBtn} onPress={() => setShowAddModal(true)}>
            <Text style={styles.addIconText}>+</Text>
          </TouchableOpacity>
        }
      />

      <View style={styles.body}>
        {/* Thanh chọn nhanh thành viên gia đình */}
        <MemberSelectorBar style={{ marginBottom: spacing.xs }} />

        {/* Top Control Bar: AI OCR Scan & Search */}
        <View style={styles.topControlRow}>
          <TouchableOpacity style={styles.ocrBtn} onPress={() => setShowCameraModal(true)}>
            <Text style={styles.ocrBtnIcon}>📸</Text>
            <Text style={styles.ocrBtnText}>Chụp ảnh bệnh án (AI OCR)</Text>
          </TouchableOpacity>
        </View>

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

        {loading && !refreshing ? (
          <LoadingState message="Đang tải danh sách hồ sơ khám..." />
        ) : filteredRecords.length === 0 ? (
          <EmptyState
            title={searchQuery ? "Không tìm thấy hồ sơ" : "Chưa có hồ sơ khám bệnh"}
            description={searchQuery ? `Không có kết quả nào khớp với từ khóa "${searchQuery}"` : "Chụp ảnh sổ khám/đơn thuốc để AI tự động nhận diện và lưu hồ sơ."}
            actionTitle="📸 Chụp ảnh bệnh án"
            onAction={() => setShowCameraModal(true)}
          />
        ) : (
          <FlatList
            data={filteredRecords}
            keyExtractor={(item) => item.id}
            renderItem={renderTimelineItem}
            contentContainerStyle={styles.listContent}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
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
        onClose={() => {
          setShowAddModal(false);
          setOcrExtractedData(null);
        }}
        onSuccess={() => {
          setOcrExtractedData(null);
          fetchRecords();
        }}
      />
      <FamilyModal visible={showFamilyModal} onClose={() => setShowFamilyModal(false)} />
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
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    paddingHorizontal: spacing.md,
    marginVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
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
    marginTop: 6,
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
    marginBottom: spacing.xs,
  },
  facilityName: {
    ...typography.h3,
    color: colors.primaryDark,
    flex: 1,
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
});
