import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Alert,
  Image,
  Platform,
  KeyboardAvoidingView,
  TouchableWithoutFeedback,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useFamily } from '../../context/FamilyContext';
import { useToast } from '../../context/ToastContext';
import { recordsService } from '../../api/records.service';
import { RecordType, MedicationItem, OCRResultData, MyFamilyItem, MedicalRecord } from '../../types';
import { colors, borderRadius, spacing, shadows } from '../../theme';
import { CalendarPicker } from '../../components/common/CalendarPicker';

interface AddMedicalRecordModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: () => void;
  initialData?: OCRResultData | null;
  editingRecord?: MedicalRecord | null;
}

export interface RecordTypeOption {
  key: RecordType;
  label: string;
  icon: string;
}

const RECORD_TYPE_OPTIONS: RecordTypeOption[] = [
  { key: 'new_exam', label: 'Khám mới', icon: '🩺' },
  { key: 're_exam', label: 'Tái khám', icon: '🔄' },
  { key: 'periodic_exam', label: 'Khám định kỳ', icon: '📅' },
  { key: 'vaccination', label: 'Tiêm chủng', icon: '💉' },
];

export const AddMedicalRecordModal: React.FC<AddMedicalRecordModalProps> = ({
  visible,
  onClose,
  onSuccess,
  initialData,
  editingRecord,
}) => {
  const { families, activeMember, setActiveMember } = useFamily();
  const toast = useToast();

  // 1. Thành viên
  const [selectedMember, setSelectedMember] = useState<{
    memberId: string;
    displayName: string;
  } | null>(null);

  // 2. Cơ sở y tế & Loại khám & Ngày khám
  const [medicalFacility, setMedicalFacility] = useState('');
  const [recordType, setRecordType] = useState<RecordType>('new_exam');
  const [examDateObj, setExamDateObj] = useState<Date>(new Date());

  // 3. Lý do, chẩn đoán, kết luận
  const [reasonForVisit, setReasonForVisit] = useState('');
  const [preliminaryDiagnosis, setPreliminaryDiagnosis] = useState('');
  const [doctorConclusion, setDoctorConclusion] = useState('');

  // 4. Ảnh / tài liệu đính kèm (Cho phép 1 hoặc nhiều ảnh)
  const [attachments, setAttachments] = useState<string[]>([]);

  // 5. Đơn thuốc đi kèm
  const [medName, setMedName] = useState('');
  const [medDosage, setMedDosage] = useState('');
  const [medFrequency, setMedFrequency] = useState('2 lần/ngày');
  const [medInstructions, setMedInstructions] = useState<'before_meal' | 'after_meal' | 'with_meal'>('after_meal');
  const [medications, setMedications] = useState<MedicationItem[]>([]);

  // Loading & Modals
  const [loading, setLoading] = useState(false);
  const [pickerModal, setPickerModal] = useState<'member' | 'type' | 'examDate' | null>(null);

  // State Lịch ngày khám (Visual Calendar)
  const [calMonth, setCalMonth] = useState(new Date().getMonth() + 1);
  const [calYear, setCalYear] = useState(new Date().getFullYear());

  // Tự động gán thành viên active khi mở modal
  useEffect(() => {
    if (activeMember) {
      setSelectedMember({
        memberId: activeMember.memberId,
        displayName: activeMember.displayName,
      });
    }
  }, [activeMember, visible]);

  // Reset & Tự động điền dữ liệu khi có initialData hoặc editingRecord
  useEffect(() => {
    if (visible) {
      if (editingRecord) {
        setMedicalFacility(editingRecord.medical_facility || editingRecord.medicalFacility || '');
        setRecordType((editingRecord.record_type || editingRecord.recordType || 'new_exam') as RecordType);
        setReasonForVisit(editingRecord.reason_for_visit || editingRecord.reasonForVisit || '');
        setPreliminaryDiagnosis(editingRecord.preliminary_diagnosis || editingRecord.preliminaryDiagnosis || '');
        setDoctorConclusion(editingRecord.doctor_conclusion || editingRecord.doctorConclusion || '');

        const examDate = editingRecord.examination_date || editingRecord.examinationDate;
        if (examDate) {
          const parsed = new Date(examDate);
          if (!isNaN(parsed.getTime())) setExamDateObj(parsed);
        }

        const rawDocs = editingRecord.document_images || editingRecord.documentImages || editingRecord.document_image_url || editingRecord.documentImageUrl;
        const documentImgs: string[] = Array.isArray(rawDocs)
          ? rawDocs
          : typeof rawDocs === 'string' && rawDocs.trim()
          ? rawDocs.split(',').filter(Boolean)
          : [];
        setAttachments(documentImgs);

        if (editingRecord.prescriptions && editingRecord.prescriptions.length > 0 && editingRecord.prescriptions[0].medications) {
          setMedications(editingRecord.prescriptions[0].medications);
        } else {
          setMedications([]);
        }
      } else if (initialData) {
        if (initialData.medicalFacility) setMedicalFacility(initialData.medicalFacility);
        if (initialData.reasonForVisit) setReasonForVisit(initialData.reasonForVisit);
        if (initialData.preliminaryDiagnosis) setPreliminaryDiagnosis(initialData.preliminaryDiagnosis);
        if (initialData.doctorConclusion) setDoctorConclusion(initialData.doctorConclusion);
        if (initialData.examinationDate) {
          const parsed = new Date(initialData.examinationDate);
          if (!isNaN(parsed.getTime())) setExamDateObj(parsed);
        }
        if (initialData.medications && initialData.medications.length > 0) {
          setMedications(initialData.medications);
        }
      } else {
        setMedicalFacility('');
        setRecordType('new_exam');
        setReasonForVisit('');
        setPreliminaryDiagnosis('');
        setDoctorConclusion('');
        setMedications([]);
        setAttachments([]);
        setExamDateObj(new Date());
      }
    }
  }, [initialData, editingRecord, visible]);

  // Format hiển thị ngày (DD/MM/YYYY)
  const formatDateDisplay = (d: Date) => {
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  };

  // Format cho API (YYYY-MM-DD)
  const formatDateISO = (d: Date) => {
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };

  const selectedTypeOption =
    RECORD_TYPE_OPTIONS.find((t) => t.key === recordType) || RECORD_TYPE_OPTIONS[0];

  // Mở bộ chọn ngày khám
  const openDatePicker = () => {
    setCalMonth(examDateObj.getMonth() + 1);
    setCalYear(examDateObj.getFullYear());
    setPickerModal('examDate');
  };

  // Đính kèm ảnh từ thư viện
  const handlePickImages = async () => {
    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissionResult.granted) {
        toast.showWarning('Vui lòng cấp quyền truy cập thư viện ảnh để đính kèm file.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsMultipleSelection: true,
        quality: 0.8,
      });

      if (!result.canceled && result.assets) {
        const newUris = result.assets.map((a) => a.uri);
        setAttachments((prev) => [...prev, ...newUris]);
      }
    } catch (e) {
      console.warn('Lỗi chọn ảnh đính kèm:', e);
    }
  };

  // Chụp ảnh đính kèm mới
  const handleTakePhoto = async () => {
    try {
      const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
      if (!permissionResult.granted) {
        toast.showWarning('Vui lòng cấp quyền máy ảnh để chụp hình đính kèm.');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        quality: 0.8,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        setAttachments((prev) => [...prev, result.assets[0].uri]);
      }
    } catch (e) {
      console.warn('Lỗi chụp ảnh đính kèm:', e);
    }
  };

  const handleRemoveAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  // Thêm thuốc vào đơn
  const handleAddMedication = () => {
    if (!medName.trim() || !medDosage.trim()) {
      toast.showWarning('Vui lòng nhập tên thuốc và liều lượng.');
      return;
    }
    const newMed: MedicationItem = {
      name: medName.trim(),
      dosage: medDosage.trim(),
      frequency: medFrequency,
      timing: { morning: true, noon: false, evening: true },
      instructions: medInstructions,
      startDate: formatDateISO(examDateObj),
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

  const handleSelectMember = (item: MyFamilyItem) => {
    setSelectedMember({
      memberId: item.member_id,
      displayName: item.display_name,
    });
    setActiveMember({
      memberId: item.member_id,
      displayName: item.display_name,
      familyId: item.family_id,
      familyName: item.family_name,
      role: item.role,
      relationship: item.relationship,
    });
    setPickerModal(null);
  };

  // Lưu hồ sơ
  const handleSubmit = async () => {
    if (!selectedMember?.memberId) {
      toast.showError('Vui lòng chọn thành viên nhận hồ sơ.');
      return;
    }
    if (!medicalFacility.trim()) {
      toast.showWarning('Vui lòng nhập Cơ sở y tế / Bệnh viện *');
      return;
    }
    if (!reasonForVisit.trim()) {
      toast.showWarning('Vui lòng nhập Lý do khám / Triệu chứng *');
      return;
    }

    setLoading(true);
    try {
      const examDateStr = formatDateISO(examDateObj);
      const payload = {
        familyMemberId: selectedMember.memberId,
        medicalFacility: medicalFacility.trim(),
        recordType,
        reasonForVisit: reasonForVisit.trim(),
        preliminaryDiagnosis: preliminaryDiagnosis.trim() || undefined,
        doctorConclusion: doctorConclusion.trim() || undefined,
        examinationDate: examDateStr,
        documentImageUrl: attachments.length > 0 ? attachments.join(',') : undefined,
        documentImages: attachments.length > 0 ? attachments : undefined,
        prescription: medications.length > 0
          ? {
              prescriptionName: `Đơn thuốc ngày ${examDateStr}`,
              medications,
            }
          : undefined,
      };

      if (editingRecord) {
        await recordsService.updateMedicalRecord(editingRecord.id, payload);
        toast.showSuccess('Đã cập nhật hồ sơ khám bệnh thành công!');
      } else {
        await recordsService.createMedicalRecord(payload);
        toast.showSuccess('Đã lưu hồ sơ khám bệnh thành công!');
      }

      // Reset form
      setMedicalFacility('');
      setReasonForVisit('');
      setPreliminaryDiagnosis('');
      setDoctorConclusion('');
      setMedications([]);
      setAttachments([]);
      onSuccess();
      onClose();
    } catch (e: any) {
      toast.showError(e?.response?.data?.message || 'Không thể tạo hồ sơ khám bệnh.');
    } finally {
      setLoading(false);
    }
  };

  // Render Visual Calendar Picker Matrix
  const renderCalendarMatrix = () => {
    const firstDay = new Date(calYear, calMonth - 1, 1).getDay(); // 0 = Sun
    const totalDays = new Date(calYear, calMonth, 0).getDate();

    const cells: (number | null)[] = [];
    for (let i = 0; i < firstDay; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= totalDays; d++) {
      cells.push(d);
    }

    const handlePrevMonth = () => {
      if (calMonth === 1) {
        setCalMonth(12);
        setCalYear(calYear - 1);
      } else {
        setCalMonth(calMonth - 1);
      }
    };

    const handleNextMonth = () => {
      if (calMonth === 12) {
        setCalMonth(1);
        setCalYear(calYear + 1);
      } else {
        setCalMonth(calMonth + 1);
      }
    };

    const handleSelectDay = (dayNum: number) => {
      const selected = new Date(calYear, calMonth - 1, dayNum);
      setExamDateObj(selected);
      setPickerModal(null);
    };

    return (
      <View style={styles.calendarContainer}>
        {/* Nav tháng năm */}
        <View style={styles.calHeaderNav}>
          <TouchableOpacity onPress={handlePrevMonth} style={styles.calNavArrow}>
            <Text style={styles.calNavArrowText}>‹</Text>
          </TouchableOpacity>
          <Text style={styles.calHeaderTitle}>
            Tháng {calMonth}, {calYear}
          </Text>
          <TouchableOpacity onPress={handleNextMonth} style={styles.calNavArrow}>
            <Text style={styles.calNavArrowText}>›</Text>
          </TouchableOpacity>
        </View>

        {/* Tiêu đề thứ trong tuần */}
        <View style={styles.calWeekDaysRow}>
          {['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'].map((w, idx) => (
            <Text key={idx} style={styles.calWeekDayText}>
              {w}
            </Text>
          ))}
        </View>

        {/* Lưới các ngày */}
        <View style={styles.calGrid}>
          {cells.map((dayNum, idx) => {
            if (dayNum === null) {
              return <View key={idx} style={styles.calCellEmpty} />;
            }

            const isSelected =
              examDateObj.getDate() === dayNum &&
              examDateObj.getMonth() + 1 === calMonth &&
              examDateObj.getFullYear() === calYear;

            return (
              <TouchableOpacity
                key={idx}
                style={[styles.calCell, isSelected && styles.calCellSelected]}
                onPress={() => handleSelectDay(dayNum)}
              >
                <Text style={[styles.calCellText, isSelected && styles.calCellTextSelected]}>
                  {dayNum}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalOverlay}
      >
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />

        <View style={styles.modalSheet}>
          {/* iOS Header Bar */}
          <View style={styles.navBar}>
            <TouchableOpacity onPress={onClose} style={styles.navBarBtn}>
              <Text style={styles.cancelText}>Hủy</Text>
            </TouchableOpacity>
            <Text style={styles.navBarTitle}>Tạo Hồ sơ Bệnh án</Text>
            <TouchableOpacity
              onPress={handleSubmit}
              disabled={loading}
              style={styles.navBarBtn}
            >
              <Text style={[styles.saveText, loading && styles.disabledText]}>
                {loading ? 'Lưu...' : 'Lưu'}
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scrollBody}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* Banner OCR nếu có trích xuất tự động */}
            {initialData ? (
              <View style={styles.ocrNoticeBanner}>
                <Text style={styles.ocrNoticeTitle}>📸 Dữ liệu đã tự động điền từ AI OCR</Text>
                <Text style={styles.ocrNoticeSub}>
                  Các thông tin đã được trích xuất từ ảnh bệnh án. Bạn có thể kiểm tra và chỉnh sửa trước khi bấm Lưu.
                </Text>
              </View>
            ) : null}

            {/* GROUP 1: THÔNG TIN NƠI KHÁM & LOẠI KHÁM */}
            <View style={styles.groupHeaderContainer}>
              <Text style={styles.groupHeaderText}>THÔNG TIN BỆNH ÁN</Text>
            </View>
            <View style={styles.cardGroup}>
              {/* Thành viên nhận hồ sơ */}
              <TouchableOpacity
                style={styles.cardRow}
                activeOpacity={0.7}
                onPress={() => setPickerModal('member')}
              >
                <Text style={styles.rowLabel}>
                  Thành viên <Text style={styles.asterisk}>*</Text>
                </Text>
                <View style={styles.rowRight}>
                  <Text style={styles.rowValueBold} numberOfLines={1}>
                    {selectedMember?.displayName || 'Chọn thành viên'}
                  </Text>
                  <Text style={styles.chevron}>›</Text>
                </View>
              </TouchableOpacity>

              <View style={styles.divider} />

              {/* Nơi khám / Bệnh viện */}
              <View style={styles.inputGroupRow}>
                <Text style={styles.rowLabel}>
                  Cơ sở y tế / Bệnh viện <Text style={styles.asterisk}>*</Text>
                </Text>
                <TextInput
                  style={styles.textInputFull}
                  placeholder="VD: Bệnh viện Chợ Rẫy, Phòng khám..."
                  placeholderTextColor="#A0AEC0"
                  value={medicalFacility}
                  onChangeText={setMedicalFacility}
                />
              </View>

              <View style={styles.divider} />

              {/* Loại khám */}
              <TouchableOpacity
                style={styles.cardRow}
                activeOpacity={0.7}
                onPress={() => setPickerModal('type')}
              >
                <Text style={styles.rowLabel}>
                  Loại khám <Text style={styles.asterisk}>*</Text>
                </Text>
                <View style={styles.rowRight}>
                  <Text style={styles.rowValue}>
                    {selectedTypeOption.icon} {selectedTypeOption.label}
                  </Text>
                  <Text style={styles.chevron}>›</Text>
                </View>
              </TouchableOpacity>

              <View style={styles.divider} />

              {/* Ngày khám */}
              <TouchableOpacity
                style={styles.cardRow}
                activeOpacity={0.7}
                onPress={openDatePicker}
              >
                <Text style={styles.rowLabel}>
                  Ngày khám <Text style={styles.asterisk}>*</Text>
                </Text>
                <View style={styles.rowRight}>
                  <Text style={styles.rowValueHighlight}>{formatDateDisplay(examDateObj)}</Text>
                  <Text style={styles.chevron}>›</Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* GROUP 2: CHI TIẾT KHÁM BỆNH */}
            <View style={styles.groupHeaderContainer}>
              <Text style={styles.groupHeaderText}>CHI TIẾT KHÁM BỆNH</Text>
            </View>
            <View style={styles.cardGroup}>
              {/* Lý do khám */}
              <View style={styles.inputGroupRow}>
                <Text style={styles.rowLabel}>
                  Lý do khám / Triệu chứng <Text style={styles.asterisk}>*</Text>
                </Text>
                <TextInput
                  style={styles.textInputFull}
                  placeholder="VD: Đau đầu, sốt nhẹ kéo dài 2 ngày..."
                  placeholderTextColor="#A0AEC0"
                  value={reasonForVisit}
                  onChangeText={setReasonForVisit}
                />
              </View>

              <View style={styles.divider} />

              {/* Chẩn đoán sơ bộ */}
              <View style={styles.inputGroupRow}>
                <Text style={styles.rowLabel}>Chẩn đoán sơ bộ</Text>
                <TextInput
                  style={styles.textInputFull}
                  placeholder="VD: Viêm họng cấp, cảm cúm..."
                  placeholderTextColor="#A0AEC0"
                  value={preliminaryDiagnosis}
                  onChangeText={setPreliminaryDiagnosis}
                />
              </View>

              <View style={styles.divider} />

              {/* Kết luận bác sĩ */}
              <View style={styles.inputGroupRow}>
                <Text style={styles.rowLabel}>Kết luận của bác sĩ</Text>
                <TextInput
                  style={[styles.textInputFull, styles.multilineInput]}
                  placeholder="VD: Nghỉ ngơi 3 ngày, tái khám nếu còn sốt..."
                  placeholderTextColor="#A0AEC0"
                  multiline
                  numberOfLines={2}
                  value={doctorConclusion}
                  onChangeText={setDoctorConclusion}
                />
              </View>
            </View>

            {/* GROUP 3: ẢNH & FILE ĐÍNH KÈM */}
            <View style={styles.groupHeaderContainer}>
              <Text style={styles.groupHeaderText}>
                ẢNH & FILE ĐÍNH KÈM ({attachments.length})
              </Text>
            </View>
            <View style={styles.cardGroup}>
              <View style={styles.attachmentCardBody}>
                <View style={styles.attachmentActionsRow}>
                  <TouchableOpacity style={styles.attachBtn} onPress={handlePickImages}>
                    <Text style={styles.attachBtnIcon}>🖼️</Text>
                    <Text style={styles.attachBtnText}>Chọn từ thư viện</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={[styles.attachBtn, styles.attachCameraBtn]} onPress={handleTakePhoto}>
                    <Text style={styles.attachBtnIcon}>📷</Text>
                    <Text style={styles.attachBtnText}>Chụp ảnh mới</Text>
                  </TouchableOpacity>
                </View>

                {attachments.length > 0 ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.previewListScroll}>
                    {attachments.map((uri, idx) => (
                      <View key={idx} style={styles.previewThumbContainer}>
                        <Image source={{ uri }} style={styles.previewThumbImage} />
                        <TouchableOpacity
                          style={styles.removeThumbBtn}
                          onPress={() => handleRemoveAttachment(idx)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <Text style={styles.removeThumbText}>✕</Text>
                        </TouchableOpacity>
                      </View>
                    ))}
                  </ScrollView>
                ) : (
                  <Text style={styles.attachmentHintText}>
                    Đính kèm 1 hoặc nhiều ảnh chụp đơn thuốc, sổ khám bệnh, xét nghiệm...
                  </Text>
                )}
              </View>
            </View>

            {/* GROUP 4: ĐƠN THUỐC KÈM THEO */}
            <View style={styles.groupHeaderContainer}>
              <Text style={styles.groupHeaderText}>ĐƠN THUỐC ĐÍNH KÈM</Text>
            </View>
            <View style={styles.cardGroup}>
              <View style={styles.prescriptionSectionCard}>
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

                <View style={styles.addMedFormInline}>
                  <Text style={styles.subLabel}>Tên thuốc mới</Text>
                  <TextInput
                    style={styles.textInputInline}
                    placeholder="VD: Paracetamol 500mg"
                    placeholderTextColor="#A0AEC0"
                    value={medName}
                    onChangeText={setMedName}
                  />

                  <View style={{ height: 8 }} />
                  <Text style={styles.subLabel}>Liều lượng</Text>
                  <TextInput
                    style={styles.textInputInline}
                    placeholder="VD: 1 viên/lần, 2 lần/ngày"
                    placeholderTextColor="#A0AEC0"
                    value={medDosage}
                    onChangeText={setMedDosage}
                  />

                  <TouchableOpacity style={styles.addMedBtn} onPress={handleAddMedication}>
                    <Text style={styles.addMedBtnText}>+ Thêm vào đơn thuốc</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {/* Submit Button Container */}
            <View style={styles.footerBtnContainer}>
              <TouchableOpacity
                style={[styles.primarySaveBtn, loading && styles.disabledBtn]}
                onPress={handleSubmit}
                activeOpacity={0.8}
                disabled={loading}
              >
                <Text style={styles.primarySaveBtnText}>
                  {loading ? 'Đang lưu...' : 'Lưu Hồ sơ Bệnh án'}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>

      {/* SUB-MODAL PICKERS */}
      {pickerModal !== null && (
        <Modal transparent animationType="fade" visible={true} onRequestClose={() => setPickerModal(null)}>
          <TouchableOpacity
            style={styles.pickerOverlay}
            activeOpacity={1}
            onPress={() => setPickerModal(null)}
          >
            <TouchableWithoutFeedback>
              <View style={styles.pickerSheet}>
                <View style={styles.pickerHeader}>
                  <Text style={styles.pickerTitle}>
                    {pickerModal === 'member' && 'Chọn thành viên nhận hồ sơ'}
                    {pickerModal === 'type' && 'Chọn loại khám bệnh'}
                    {pickerModal === 'examDate' && 'Chọn ngày khám bệnh'}
                  </Text>
                  <TouchableOpacity onPress={() => setPickerModal(null)}>
                    <Text style={styles.pickerDoneText}>Xong</Text>
                  </TouchableOpacity>
                </View>

                <ScrollView style={{ maxHeight: 340 }}>
                  {/* Member Picker */}
                  {pickerModal === 'member' &&
                    families.map((item) => (
                      <TouchableOpacity
                        key={item.member_id}
                        style={[
                          styles.pickerOption,
                          selectedMember?.memberId === item.member_id && styles.pickerOptionActive,
                        ]}
                        onPress={() => handleSelectMember(item)}
                      >
                        <Text
                          style={[
                            styles.pickerOptionText,
                            selectedMember?.memberId === item.member_id && styles.pickerOptionTextActive,
                          ]}
                        >
                          👤 {item.display_name} ({item.relationship || item.role})
                        </Text>
                        {selectedMember?.memberId === item.member_id && (
                          <Text style={styles.checkmark}>✓</Text>
                        )}
                      </TouchableOpacity>
                    ))}

                  {/* Record Type Picker */}
                  {pickerModal === 'type' &&
                    RECORD_TYPE_OPTIONS.map((item) => (
                      <TouchableOpacity
                        key={item.key}
                        style={[
                          styles.pickerOption,
                          recordType === item.key && styles.pickerOptionActive,
                        ]}
                        onPress={() => {
                          setRecordType(item.key);
                          setPickerModal(null);
                        }}
                      >
                        <Text
                          style={[
                            styles.pickerOptionText,
                            recordType === item.key && styles.pickerOptionTextActive,
                          ]}
                        >
                          {item.icon} {item.label}
                        </Text>
                        {recordType === item.key && <Text style={styles.checkmark}>✓</Text>}
                      </TouchableOpacity>
                    ))}

                  {/* Exam Date Picker (Visual Calendar Matrix) */}
                  {pickerModal === 'examDate' && (
                    <CalendarPicker
                      value={`${examDateObj.getFullYear()}-${String(examDateObj.getMonth() + 1).padStart(2, '0')}-${String(examDateObj.getDate()).padStart(2, '0')}`}
                      onDateChange={(dateStr) => {
                        const parts = dateStr.split('-').map(Number);
                        setExamDateObj(new Date(parts[0], parts[1] - 1, parts[2]));
                        setPickerModal(null);
                      }}
                    />
                  )}
                </ScrollView>
              </View>
            </TouchableWithoutFeedback>
          </TouchableOpacity>
        </Modal>
      )}
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  modalSheet: {
    backgroundColor: '#F2F2F7',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '92%',
    overflow: 'hidden',
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    height: 52,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E5EA',
  },
  navBarBtn: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.xs,
    minWidth: 50,
  },
  navBarTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: '#000000',
  },
  cancelText: {
    fontSize: 16,
    color: '#007AFF',
  },
  saveText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#007AFF',
    textAlign: 'right',
  },
  disabledText: {
    color: '#C7C7CC',
  },
  scrollBody: {
    flexGrow: 0,
  },
  scrollContent: {
    paddingVertical: spacing.md,
  },
  ocrNoticeBanner: {
    backgroundColor: '#E6F4F1',
    marginHorizontal: 16,
    padding: spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#129477' + '40',
    marginBottom: 12,
  },
  ocrNoticeTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0e745d',
    marginBottom: 4,
  },
  ocrNoticeSub: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 18,
  },
  groupHeaderContainer: {
    paddingHorizontal: 32,
    paddingTop: 16,
    paddingBottom: 6,
  },
  groupHeaderText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6C6C70',
    letterSpacing: -0.2,
  },
  cardGroup: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E5E5EA',
    overflow: 'hidden',
    marginBottom: 12,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: 48,
  },
  rowLabel: {
    fontSize: 16,
    fontWeight: '400',
    color: '#000000',
  },
  asterisk: {
    color: '#FF3B30',
    fontWeight: '600',
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowValue: {
    fontSize: 16,
    color: '#8E8E93',
  },
  rowValueBold: {
    fontSize: 16,
    fontWeight: '600',
    color: '#007AFF',
  },
  rowValueHighlight: {
    fontSize: 16,
    fontWeight: '600',
    color: '#007AFF',
  },
  chevron: {
    fontSize: 20,
    color: '#C7C7CC',
    marginLeft: 6,
    fontWeight: '300',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E5E5EA',
    marginLeft: 16,
  },
  inputGroupRow: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  textInputFull: {
    fontSize: 16,
    color: '#000000',
    paddingVertical: 6,
    marginTop: 4,
  },
  multilineInput: {
    minHeight: 44,
  },
  attachmentCardBody: {
    padding: 16,
  },
  attachmentActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  attachBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E5F1FF',
    borderRadius: 12,
    paddingVertical: 10,
    marginRight: 8,
  },
  attachCameraBtn: {
    backgroundColor: '#F0FDFA',
    marginRight: 0,
  },
  attachBtnIcon: {
    fontSize: 16,
    marginRight: 6,
  },
  attachBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#007AFF',
  },
  previewListScroll: {
    marginTop: 8,
  },
  previewThumbContainer: {
    position: 'relative',
    marginRight: 10,
    marginTop: 6,
  },
  previewThumbImage: {
    width: 72,
    height: 72,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E5EA',
  },
  removeThumbBtn: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FF3B30',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },
  removeThumbText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  attachmentHintText: {
    fontSize: 13,
    color: '#8E8E93',
    marginTop: 4,
    fontStyle: 'italic',
  },
  prescriptionSectionCard: {
    padding: 16,
  },
  medCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F2F2F7',
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
  },
  medMeta: {
    flex: 1,
  },
  medTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#000000',
  },
  medSub: {
    fontSize: 13,
    color: '#8E8E93',
    marginTop: 2,
  },
  removeText: {
    fontSize: 13,
    color: '#FF3B30',
    fontWeight: '600',
  },
  addMedFormInline: {
    backgroundColor: '#F8FAFC',
    padding: 12,
    borderRadius: 12,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  subLabel: {
    fontSize: 13,
    color: '#8E8E93',
    marginBottom: 4,
  },
  textInputInline: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
    color: '#000000',
    borderWidth: 1,
    borderColor: '#E5E5EA',
  },
  addMedBtn: {
    marginTop: 10,
    backgroundColor: '#E5F1FF',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  addMedBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#007AFF',
  },
  footerBtnContainer: {
    marginTop: 16,
    marginHorizontal: 16,
    marginBottom: 24,
  },
  primarySaveBtn: {
    backgroundColor: '#007AFF',
    borderRadius: 16,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledBtn: {
    opacity: 0.6,
  },
  primarySaveBtnText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '600',
  },
  pickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'flex-end',
  },
  pickerSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 34,
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    height: 50,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E5EA',
  },
  pickerTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000000',
  },
  pickerDoneText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#007AFF',
  },
  pickerOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F2F2F7',
  },
  pickerOptionActive: {
    backgroundColor: '#F2F2F7',
  },
  pickerOptionText: {
    fontSize: 16,
    color: '#000000',
  },
  pickerOptionTextActive: {
    color: '#007AFF',
    fontWeight: '600',
  },
  checkmark: {
    fontSize: 16,
    color: '#007AFF',
    fontWeight: '600',
  },
  calendarContainer: {
    padding: 16,
  },
  calHeaderNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  calNavArrow: {
    padding: 8,
  },
  calNavArrowText: {
    fontSize: 24,
    color: '#007AFF',
    fontWeight: '300',
  },
  calHeaderTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000000',
  },
  calWeekDaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  calWeekDayText: {
    width: 38,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '600',
    color: '#8E8E93',
  },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calCellEmpty: {
    width: '14.28%',
    height: 38,
  },
  calCell: {
    width: '14.28%',
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calCellSelected: {
    backgroundColor: '#007AFF',
    borderRadius: 19,
  },
  calCellText: {
    fontSize: 15,
    color: '#000000',
  },
  calCellTextSelected: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
});
