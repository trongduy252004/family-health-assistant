import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Image,
  Switch,
  Platform,
  KeyboardAvoidingView,
  TouchableWithoutFeedback,
  ActivityIndicator,
} from 'react-native';
import { Modal } from '../../components/common/SafeModal';
import { useFamily } from '../../context/FamilyContext';
import { useToast } from '../../context/ToastContext';
import { useNotifications } from '../../context/NotificationContext';
import { recordsService } from '../../api/records.service';
import { remindersService } from '../../api/reminders.service';
import { aiService } from '../../api/ai.service';
import { RecordType, MedicationItem, OCRResultData, FamilyMember, MedicalRecord, FrequencyType, LabResult, Reminder } from '../../types';
import { spacing } from '../../theme';
import { CalendarPicker } from '../../components/common/CalendarPicker';
import { parseDocumentAttachments, takePhotoWithCamera, pickPhotoFromGallery, DocumentAttachment } from '../../utils/cameraHelper';
import { getReminderDateRange } from '../../utils/datetime';
import { buildReceiptNotes, receiptScanErrorMessage } from '../../utils/receiptScan';
import { deriveScheduleFromUsage } from '../../utils/prescriptionUsage';
import { COMMON_LAB_TESTS, computeLabFlag, labFlagLabel } from '../../utils/labResults';

import { AppIcon, withIcons } from '../../components/common/AppIcon';
import { VIETNAM_HOSPITALS, VIETNAM_VACCINE_CENTERS, searchFacilities, normalizeVi } from '../../data/vietnamHospitals';
import { WheelColumn } from '../../components/common/WheelColumn';
export interface MedicalExpenseInputItem {
  id: string;
  category: string;
  amount: number;
  notes?: string;
  receiptUrl?: string;
}

// Tên thuốc dùng để ghép thuốc trong đơn với lịch nhắc "Nhắc uống thuốc: <tên>"
const normalizeMedName = (name: string) => String(name || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
const medNameFromReminderTitle = (title: string) => String(title || '').replace(/^\s*nhắc\s*uống\s*thuốc\s*:?\s*/i, '');

const MED_REPEAT_OPTIONS: { key: FrequencyType; label: string }[] = [
  { key: 'daily', label: 'Hàng ngày' },
  { key: 'weekly', label: 'Hàng tuần' },
  { key: 'monthly', label: 'Hàng tháng' },
  { key: 'custom', label: 'Tùy chỉnh' },
];

const MED_DAYS_OF_WEEK = [
  { day: 1, label: 'T2' },
  { day: 2, label: 'T3' },
  { day: 3, label: 'T4' },
  { day: 4, label: 'T5' },
  { day: 5, label: 'T6' },
  { day: 6, label: 'T7' },
  { day: 0, label: 'CN' },
];

interface AddMedicalRecordModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: () => void;
  onRequestScan?: () => void;
  initialData?: OCRResultData | null;
  editingRecord?: MedicalRecord | null;
}

export interface RecordTypeOption {
  key: RecordType;
  label: string;
  icon: string;
}

const RECORD_TYPE_OPTIONS: RecordTypeOption[] = [
  { key: 'new_exam', label: 'Khám bệnh', icon: '🩺' },
  { key: 're_exam', label: 'Tái khám', icon: '🔄' },
  { key: 'periodic_exam', label: 'Định kỳ', icon: '📅' },
  { key: 'lab_test', label: 'Xét nghiệm', icon: '🧪' },
  { key: 'inpatient', label: 'Nằm viện', icon: '🏥' },
];

type VitalKey = 'pulse' | 'systolicBp' | 'diastolicBp' | 'temperature' | 'weight' | 'spo2';
const VITAL_FIELDS: { key: VitalKey; label: string; unit: string }[] = [
  { key: 'systolicBp', label: 'HA tâm thu', unit: 'mmHg' },
  { key: 'diastolicBp', label: 'HA tâm trương', unit: 'mmHg' },
  { key: 'pulse', label: 'Mạch', unit: 'l/ph' },
  { key: 'temperature', label: 'Nhiệt độ', unit: '°C' },
  { key: 'weight', label: 'Cân nặng', unit: 'kg' },
  { key: 'spo2', label: 'SpO₂', unit: '%' },
];
const EMPTY_VITALS: Record<VitalKey, string> = { pulse: '', systolicBp: '', diastolicBp: '', temperature: '', weight: '', spo2: '' };

/** Chuỗi YYYY-MM-DD (hoặc ISO) → Date theo giờ địa phương */
const parseLocalDate = (v?: string | null): Date | null => {
  if (!v) return null;
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return isNaN(d.getTime()) ? null : d;
};

const isExamType = (t: RecordType) => t === 'new_exam' || t === 're_exam' || t === 'periodic_exam';

export const AddMedicalRecordModal: React.FC<AddMedicalRecordModalProps> = ({
  visible,
  onClose,
  onSuccess,
  onRequestScan,
  initialData,
  editingRecord,
}) => {
  const { families, activeMember, setActiveMember, canOperateMember } = useFamily();
  const toast = useToast();
  const { refreshNotifications } = useNotifications();

  const operableFamilies = useMemo(() => {
    return families.filter((f) => canOperateMember(f));
  }, [families, canOperateMember]);

  // 1. Thành viên
  const [selectedMember, setSelectedMember] = useState<FamilyMember | null>(null);

  // 2. Cơ sở y tế & Loại khám & Ngày khám
  const [medicalFacility, setMedicalFacility] = useState('');
  const [facilityFocused, setFacilityFocused] = useState(false);
  const [recordType, setRecordType] = useState<RecordType>('new_exam');
  // Gợi ý nhanh bệnh viện lớn (hoặc nơi tiêm chủng) theo từ khoá đang gõ, không phân biệt dấu
  const facilitySuggestions = useMemo(() => {
    const list = recordType === 'vaccination' ? VIETNAM_VACCINE_CENTERS : VIETNAM_HOSPITALS;
    const results = searchFacilities(medicalFacility, list, 6);
    // Đã chọn đúng một gợi ý thì không hiện lại danh sách
    if (results.length === 1 && normalizeVi(results[0].name) === normalizeVi(medicalFacility)) return [];
    return results;
  }, [medicalFacility, recordType]);
  const [examDateObj, setExamDateObj] = useState<Date>(new Date());

  // 3. Lý do, chẩn đoán, kết luận
  const [reasonForVisit, setReasonForVisit] = useState('');
  const [preliminaryDiagnosis, setPreliminaryDiagnosis] = useState('');
  const [doctorConclusion, setDoctorConclusion] = useState('');

  // 4. Ảnh / tài liệu đính kèm (Cho phép 1 hoặc nhiều ảnh)
  const [attachments, setAttachments] = useState<DocumentAttachment[]>([]);

  // 4b. Trường theo giấy tờ y tế Việt Nam
  const [department, setDepartment] = useState('');
  const [doctorName, setDoctorName] = useState('');
  const [icdCode, setIcdCode] = useState('');
  const [followUpDate, setFollowUpDate] = useState<Date | null>(null);
  const [dischargeDate, setDischargeDate] = useState<Date | null>(null);
  const [treatmentMethod, setTreatmentMethod] = useState('');
  const [visitVitals, setVisitVitals] = useState<Record<VitalKey, string>>(EMPTY_VITALS);
  const [vaccineName, setVaccineName] = useState('');
  const [vaccineDisease, setVaccineDisease] = useState('');
  const [vaccineDose, setVaccineDose] = useState('');
  const [vaccineLot, setVaccineLot] = useState('');
  const [vaccineReaction, setVaccineReaction] = useState('');
  const [labResults, setLabResults] = useState<LabResult[]>([]);
  const [showLabPresets, setShowLabPresets] = useState(false);
  const [showMoreDetails, setShowMoreDetails] = useState(false);
  // Đơn thuốc đính kèm được thu gọn mặc định, giống phần "Thêm chi tiết"
  const [showPrescription, setShowPrescription] = useState(false);
  /** Các ô do AI điền sẵn (tô màu để người dùng soát lại) */
  const [aiFilled, setAiFilled] = useState<Set<string>>(new Set());
  const [aiDocLabel, setAiDocLabel] = useState<string | null>(null);

  const resetExtendedFields = () => {
    setDepartment('');
    setDoctorName('');
    setIcdCode('');
    setFollowUpDate(null);
    setDischargeDate(null);
    setTreatmentMethod('');
    setVisitVitals(EMPTY_VITALS);
    setVaccineName('');
    setVaccineDisease('');
    setVaccineDose('');
    setVaccineLot('');
    setVaccineReaction('');
    setLabResults([]);
    setShowLabPresets(false);
    setShowMoreDetails(false);
    setShowPrescription(false);
    setAiFilled(new Set());
    setAiDocLabel(null);
  };

  const vitalsFrom = (v?: any): Record<VitalKey, string> => {
    const out = { ...EMPTY_VITALS };
    if (v) (Object.keys(out) as VitalKey[]).forEach((k) => (out[k] = v[k] !== undefined && v[k] !== null ? String(v[k]) : ''));
    return out;
  };

  // 5. Đơn thuốc đi kèm & Đặt lịch nhắc uống thuốc (Tương tự AddReminderModal)
  const [medName, setMedName] = useState('');
  const [medQuantity, setMedQuantity] = useState('');
  const [medUsage, setMedUsage] = useState('');
  const [medInstructions] = useState<'before_meal' | 'after_meal' | 'with_meal'>('after_meal');
  const [medCreateReminder, setMedCreateReminder] = useState<boolean>(false);
  const [medStartDate, setMedStartDate] = useState<Date>(new Date());
  const [medReminderTimes, setMedReminderTimes] = useState<string[]>(['08:00', '20:00']);
  const [medFrequencyType, setMedFrequencyType] = useState<FrequencyType>('daily');
  const [medCustomDays, setMedCustomDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [medHasEndDate, setMedHasEndDate] = useState<boolean>(false);
  const [medEndDate, setMedEndDate] = useState<Date>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d;
  });
  const [, setMedEndDateDays] = useState<number>(7);
  const [medEnableNotification, setMedEnableNotification] = useState<boolean>(true);
  const [editingMedTimeIndex, setEditingMedTimeIndex] = useState<number | null>(null);
  const [tempMedHour, setTempMedHour] = useState('08');
  const [tempMedMinute, setTempMedMinute] = useState('00');
  const [medications, setMedications] = useState<MedicationItem[]>([]);
  // Lịch nhắc uống thuốc đang gắn với bệnh án đang sửa: thuốc bị xoá khỏi đơn thì xoá lịch nhắc tương ứng
  const [ownedMedReminderIds, setOwnedMedReminderIds] = useState<string[]>([]);
  // Đang sửa giờ nhắc của thuốc nào trong bảng (null = ô thêm thuốc mới)
  const [editingMedRow, setEditingMedRow] = useState<number | null>(null);
  const [editingMedDetail, setEditingMedDetail] = useState<{
    row: number;
    name: string;
    totalQuantity: string;
    usageInstructions: string;
  } | null>(null);
  // Đang chọn tần suất / ngày kết thúc riêng cho thuốc nào (null = lịch nhắc chung của cả đơn)
  const [rowPickerTarget, setRowPickerTarget] = useState<number | null>(null);
  // Người dùng vừa chỉnh lịch nhắc chung thì áp dụng cho mọi thuốc trong đơn
  const sharedReminderTouched = useRef(false);
  // Đã có thuốc (sửa bệnh án, quét đơn, AI điền) thì tự mở phần đơn thuốc
  useEffect(() => {
    if (medications.length > 0) setShowPrescription(true);
  }, [medications.length]);
  const [scanningPrescription, setScanningPrescription] = useState<boolean>(false);
  const [prescriptionInteraction, setPrescriptionInteraction] = useState<{
    hasInteraction: boolean;
    severity: 'none' | 'moderate' | 'severe' | 'critical';
    conflictingDrugs: string[];
    warningMessage: string;
    clinicalAdvice: string;
    interactions?: { drugs: string[]; severity: string; warning: string; advice: string; source?: string }[];
  } | null>(null);
  const [currentMedsForCheck, setCurrentMedsForCheck] = useState<string[]>([]);

  // Lấy danh sách thuốc thành viên ĐANG dùng (lịch nhắc uống thuốc còn hiệu lực) để đối chiếu tương tác
  useEffect(() => {
    let cancelled = false;
    if (!visible || !selectedMember?.id) {
      setCurrentMedsForCheck([]);
      return;
    }
    remindersService
      .getMemberReminders(selectedMember.id)
      .then((list) => {
        if (cancelled) return;
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const names = (list || [])
          .filter((r) => r.reminderType === 'medication' && r.isActive !== false)
          .filter((r) => {
            const { endDate } = getReminderDateRange(r);
            return !endDate || endDate.getTime() >= todayStart.getTime();
          })
          .map((r) => (r.title || '').replace(/^(nhắc\s*)?(uống|dùng)\s*(thuốc)?\s*:?\s*/i, '').trim())
      .flatMap((t) => t.split(/\s*[&+,;]\s*|\s+và\s+/i))
      .map((t) => t.replace(/\(.*?\)/g, '').trim())
      .filter((t) => t.length >= 3)
          .filter(Boolean);
        setCurrentMedsForCheck(Array.from(new Set(names)));
      })
      .catch(() => !cancelled && setCurrentMedsForCheck([]));
    return () => {
      cancelled = true;
    };
  }, [visible, selectedMember?.id]);

  // Tự động kiểm tra tương tác thuốc mỗi khi danh sách thuốc trong đơn thay đổi (nhập tay hoặc quét AI)
  const newMedNamesKey = medications.map((m) => (m.name || '').trim()).filter(Boolean).join('||');
  useEffect(() => {
    if (!visible) return;
    const newNames = newMedNamesKey ? newMedNamesKey.split('||') : [];
    const normalize = (x: string) => x.toLowerCase().replace(/\s+/g, ' ').trim();
    const newSet = new Set(newNames.map(normalize));
    const existing = currentMedsForCheck.filter((n) => !newSet.has(normalize(n)));
    const all = [...newNames, ...existing];
    if (newNames.length === 0 || all.length < 2) {
      setPrescriptionInteraction(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await aiService.checkDrugInteractions(all);
        if (cancelled) return;
        if (res?.hasInteraction) {
          const existingInvolved = existing.filter((e) => (res.conflictingDrugs || []).includes(e));
          setPrescriptionInteraction({
            ...res,
            warningMessage:
              existingInvolved.length > 0
                ? `${res.warningMessage} (Liên quan thuốc đang dùng: ${existingInvolved.join(', ')})`
                : res.warningMessage,
          });
        } else {
          setPrescriptionInteraction(null);
        }
      } catch {
        // Bỏ qua lỗi mạng, giữ nguyên cảnh báo hiện tại
      }
    }, 600);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [visible, newMedNamesKey, currentMedsForCheck]);

  // 6. Danh sách Chi phí y tế nhập kèm (Cho phép nhập nhiều khoản)
  const [expensesList, setExpensesList] = useState<MedicalExpenseInputItem[]>([]);
  const [expCategory, setExpCategory] = useState<string>('Khám bệnh');
  const [expAmount, setExpAmount] = useState<string>('');
  const [expNotes, setExpNotes] = useState<string>('');
  const [expReceiptUrl, setExpReceiptUrl] = useState<string>('');
  const [scanningReceipt, setScanningReceipt] = useState<boolean>(false);

  // Loading & Modals
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  // Lỗi hiển thị ở đầu form: cuộn lên để người dùng thấy ngay khi bấm Lưu ở cuối form
  const formScrollRef = useRef<any>(null);
  useEffect(() => {
    if (formError) formScrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [formError]);
  const [pickerModal, setPickerModal] = useState<
    | 'member' | 'type' | 'examDate' | 'expenseCategory' | 'medRepeat' | 'medTimePicker' | 'medStartDate' | 'medEndDate'
    | 'followUpDate' | 'dischargeDate' | null
  >(null);

  // State Lịch ngày khám (Visual Calendar)
  const [, setCalMonth] = useState(new Date().getMonth() + 1);
  const [, setCalYear] = useState(new Date().getFullYear());

  // Tự động gán thành viên active khi mở modal
  useEffect(() => {
    if (activeMember && canOperateMember(activeMember)) {
      setSelectedMember(activeMember);
    } else if (operableFamilies && operableFamilies.length > 0) {
      setSelectedMember(operableFamilies[0]);
    } else {
      setSelectedMember(null);
    }
  }, [activeMember, operableFamilies, visible, canOperateMember]);

  // Reset & Tự động điền dữ liệu khi có initialData hoặc editingRecord
  useEffect(() => {
    if (visible) {
      if (editingRecord) {
        const targetMemberId = editingRecord.familyMemberId;
        if (targetMemberId && families.length > 0) {
          const found = families.find((f) => f.id === targetMemberId);
          if (found) {
            setSelectedMember(found);
          }
        }

        setMedicalFacility(editingRecord.medicalFacility || '');
        setRecordType((editingRecord.recordType || 'new_exam') as RecordType);
        setReasonForVisit(editingRecord.reasonForVisit || '');
        setPreliminaryDiagnosis(editingRecord.preliminaryDiagnosis || '');
        setDoctorConclusion(editingRecord.doctorConclusion || '');
        resetExtendedFields();
        setDepartment(editingRecord.department || '');
        setDoctorName(editingRecord.doctorName || '');
        setIcdCode(editingRecord.icdCode || '');
        setFollowUpDate(parseLocalDate(editingRecord.followUpDate));
        setDischargeDate(parseLocalDate(editingRecord.dischargeDate));
        const det: any = editingRecord.details || {};
        setTreatmentMethod(det.treatmentMethod || '');
        setVisitVitals(vitalsFrom(det.visitVitals));
        setVaccineName(det.vaccine?.name || '');
        setVaccineDisease(det.vaccine?.disease || '');
        setVaccineDose(det.vaccine?.doseOrder ? String(det.vaccine.doseOrder) : '');
        setVaccineLot(det.vaccine?.lotNumber || '');
        setVaccineReaction(det.vaccine?.reaction || '');
        setLabResults(
          (editingRecord.labResults || []).map((r) => ({
            testName: r.testName,
            resultValue: r.resultValue,
            unit: r.unit || '',
            referenceRange: r.referenceRange || '',
            flag: (r.flag as any) || null,
          }))
        );
        setShowMoreDetails(Boolean(editingRecord.department || editingRecord.doctorName || det.visitVitals));

        const examDate = editingRecord.examinationDate;
        let examDateStr = formatDateISO(new Date());
        if (examDate) {
          const parsed = new Date(examDate);
          if (!isNaN(parsed.getTime())) {
            setExamDateObj(parsed);
            examDateStr = formatDateISO(parsed);
          }
        }

        const rawDocs = editingRecord.documentImages;
        setAttachments(parseDocumentAttachments(rawDocs));

        if (editingRecord.prescriptions && editingRecord.prescriptions.length > 0 && editingRecord.prescriptions[0].medications) {
          const rawMeds = editingRecord.prescriptions[0].medications;
          const normalizedMeds: MedicationItem[] = rawMeds.map((m: any) => ({
            ...m,
            name: m.name || '',
            totalQuantity: m.totalQuantity ?? '',
            usageInstructions: m.usageInstructions ?? '',
            dosage: m.dosage || '',
            frequency: m.frequency || 'Hàng ngày',
            timing: m.timing || { morning: true, noon: false, evening: true },
            instructions: m.instructions || 'after_meal',
            startDate: m.startDate || examDateStr,
            endDate: m.endDate,
            // Trạng thái nhắc lấy từ lịch nhắc thật (xem effect đồng bộ bên dưới)
            createReminder: false,
            reminderId: undefined,
          }));
          setMedications(normalizedMeds);
        } else {
          setMedications([]);
          setEditingMedDetail(null);
        }

        // Nạp danh sách viện phí / chi phí y tế đã đính kèm hồ sơ
        if (editingRecord.expenses && editingRecord.expenses.length > 0) {
          const loadedExpenses: MedicalExpenseInputItem[] = editingRecord.expenses.map((e: any) => ({
            id: String(e.id || Date.now() + Math.random()),
            category: e.category || 'Khám bệnh',
            amount: Number(e.totalAmount ?? 0),
            notes: e.notes || undefined,
            receiptUrl: e.receiptUrl || undefined,
          }));
          setExpensesList(loadedExpenses);
        } else {
          setExpensesList([]);
        }
      } else if (initialData) {
        resetExtendedFields();
        const filled = new Set<string>();
        const mark = (key: string, val: any) => {
          if (val !== undefined && val !== null && val !== '' && !(Array.isArray(val) && val.length === 0)) filled.add(key);
        };
        if (initialData.recordType) setRecordType(initialData.recordType);
        setAiDocLabel(initialData.documentTypeLabel || 'Giấy tờ y tế');
        mark('facility', initialData.medicalFacility);
        mark('reason', initialData.reasonForVisit);
        mark('diagnosis', initialData.preliminaryDiagnosis);
        mark('conclusion', initialData.doctorConclusion);
        mark('examDate', initialData.examinationDate);
        mark('department', initialData.department);
        mark('doctor', initialData.doctorName);
        mark('icd', initialData.icdCode);
        mark('followUp', initialData.followUpDate);
        mark('discharge', initialData.dischargeDate);
        mark('treatment', initialData.treatmentMethod);
        mark('labs', initialData.labResults);
        mark('vaccine', initialData.vaccine?.name);
        setDepartment(initialData.department || '');
        setDoctorName(initialData.doctorName || '');
        setIcdCode(initialData.icdCode || '');
        setFollowUpDate(parseLocalDate(initialData.followUpDate));
        setDischargeDate(parseLocalDate(initialData.dischargeDate));
        setTreatmentMethod(initialData.treatmentMethod || '');
        if (initialData.visitVitals) {
          setVisitVitals(vitalsFrom(initialData.visitVitals));
          filled.add('vitals');
        }
        if (initialData.vaccine) {
          setVaccineName(initialData.vaccine.name || '');
          setVaccineDisease(initialData.vaccine.disease || '');
          setVaccineDose(initialData.vaccine.doseOrder ? String(initialData.vaccine.doseOrder) : '');
          setVaccineLot(initialData.vaccine.lotNumber || '');
        }
        setLabResults(
          (initialData.labResults || []).map((r) => ({ ...r, flag: computeLabFlag(r.resultValue, r.referenceRange) }))
        );
        setAttachments(initialData.scannedImageUri ? [{ uri: initialData.scannedImageUri }] : []);
        setShowMoreDetails(Boolean(initialData.department || initialData.doctorName || initialData.visitVitals));
        setAiFilled(filled);
        setMedicalFacility(initialData.medicalFacility || '');
        setReasonForVisit(initialData.reasonForVisit || '');
        setPreliminaryDiagnosis(initialData.preliminaryDiagnosis || '');
        setDoctorConclusion(initialData.doctorConclusion || '');
        setMedications([]);
        setEditingMedDetail(null);
        if (initialData.medicalFacility) setMedicalFacility(initialData.medicalFacility);
        if (initialData.reasonForVisit) setReasonForVisit(initialData.reasonForVisit);
        if (initialData.preliminaryDiagnosis) setPreliminaryDiagnosis(initialData.preliminaryDiagnosis);
        if (initialData.doctorConclusion) setDoctorConclusion(initialData.doctorConclusion);
        if (initialData.examinationDate) {
          const parsed = new Date(initialData.examinationDate);
          if (!isNaN(parsed.getTime())) {
            setExamDateObj(parsed);
            setMedStartDate(parsed);
            const nEnd = new Date(parsed);
            nEnd.setDate(nEnd.getDate() + 7);
            setMedEndDate(nEnd);
          }
        }
        if (initialData.medications && initialData.medications.length > 0) {
          const baseDate = parseLocalDate(initialData.dischargeDate) || parseLocalDate(initialData.examinationDate) || new Date();
          const mapped: MedicationItem[] = initialData.medications.map((m: any) => {
            const schedule = deriveScheduleFromUsage(m.usageInstructions, m.totalQuantity);
            const endD = new Date(baseDate);
            if (schedule.days) endD.setDate(endD.getDate() + schedule.days - 1);
            return {
              name: m.name || '',
              totalQuantity: m.totalQuantity || '',
              usageInstructions: m.usageInstructions || '',
              dosage: 'Theo đơn',
              frequency: schedule.frequencyLabel,
              timing: schedule.timing,
              instructions: schedule.instructions,
              startDate: formatDateISO(baseDate),
              createReminder: false,
              reminderTimes: schedule.reminderTimes,
              reminderFrequency: 'daily',
              hasEndDate: Boolean(schedule.days),
              endDate: schedule.days ? formatDateISO(endD) : undefined,
              endDateDays: schedule.days,
              enableNotification: true,
            };
          });
          setMedications(mapped);
        }
      } else {
        setMedicalFacility('');
        resetExtendedFields();
        setRecordType('new_exam');
        setReasonForVisit('');
        setPreliminaryDiagnosis('');
        setDoctorConclusion('');
        setMedications([]);
        setEditingMedDetail(null);
        setAttachments([]);
        setExpensesList([]);
        setExpAmount('');
        setExpNotes('');
        setExpReceiptUrl('');
        const nowD = new Date();
        setExamDateObj(nowD);
        setMedStartDate(nowD);
        const defEnd = new Date(nowD);
        defEnd.setDate(defEnd.getDate() + 7);
        setMedEndDate(defEnd);
        setMedCreateReminder(false);
        setMedHasEndDate(false);
        setMedReminderTimes(['08:00', '20:00']);
        setMedFrequencyType('daily');
      }
    }
  }, [initialData, editingRecord, visible]);

  useEffect(() => {
    sharedReminderTouched.current = false;
  }, [visible, editingRecord?.id]);

  // Lịch nhắc chung (phần dưới đơn thuốc) áp dụng cho tất cả thuốc; sau đó vẫn chỉnh riêng được từng thuốc ở bảng
  useEffect(() => {
    if (!sharedReminderTouched.current) return;
    const start = formatDateISO(medStartDate);
    const end = medHasEndDate ? formatDateISO(medEndDate) : undefined;
    const days = medHasEndDate
      ? Math.max(1, Math.round((medEndDate.getTime() - medStartDate.getTime()) / 86400000))
      : undefined;
    setMedications((prev) =>
      prev.length === 0
        ? prev
        : prev.map((m) => ({
            ...m,
            createReminder: medCreateReminder,
            reminderTimes: [...medReminderTimes].sort(),
            reminderFrequency: medFrequencyType,
            customDays: medFrequencyType === 'custom' ? [...medCustomDays] : undefined,
            startDate: start,
            endDate: end,
            hasEndDate: medHasEndDate,
            endDateDays: days,
            enableNotification: medEnableNotification,
          }))
    );
  }, [
    medCreateReminder,
    medReminderTimes,
    medFrequencyType,
    medCustomDays,
    medStartDate,
    medHasEndDate,
    medEndDate,
    medEnableNotification,
  ]);

  // Sửa bệnh án: đọc lịch nhắc uống thuốc đã lưu của bệnh án để bảng thuốc hiện đúng giờ, tần suất, ngày kết thúc
  useEffect(() => {
    if (!visible || !editingRecord?.id) {
      setOwnedMedReminderIds([]);
      return;
    }
    const memberId = editingRecord.familyMemberId;
    if (!memberId) return;
    let cancelled = false;
    const recordId = editingRecord.id;
    const facility = String(editingRecord.medicalFacility || '').trim();
    const initialNames: string[] = (editingRecord.prescriptions?.[0]?.medications || []).map((m: any) => m?.name || '');
    remindersService
      .getMemberReminders(memberId)
      .then((list) => {
        if (cancelled) return;
        const medReminders = (list || []).filter((r) => r.reminderType === 'medication');
        const linked = medReminders.filter((r) => r.medicalRecordId === recordId);
        // Lịch nhắc tạo trước khi có liên kết: nhận theo tên thuốc + nơi khám ghi trong ghi chú
        const legacy = facility
          ? medReminders.filter(
              (r) => !r.medicalRecordId && String(r.notes || '').includes(`Theo đơn khám bệnh tại ${facility}`)
            )
          : [];
        const used = new Set<string>();
        const byName = new Map<string, Reminder[]>();
        for (const name of initialNames) {
          const key = normalizeMedName(name);
          const match = [...linked, ...legacy].find(
            (r) => !used.has(r.id) && normalizeMedName(medNameFromReminderTitle(r.title)) === key
          );
          if (!match) continue;
          used.add(match.id);
          byName.set(key, [...(byName.get(key) || []), match]);
        }
        linked.forEach((r) => used.add(r.id));
        setOwnedMedReminderIds(Array.from(used));
        setMedications((prev) => {
          const queues = new Map(Array.from(byName.entries()).map(([k, v]) => [k, [...v]]));
          return prev.map((m) => {
            if (m.reminderId) return m;
            const r = queues.get(normalizeMedName(m.name || ''))?.shift();
            if (!r) return m;
            const end = r.endDate ? String(r.endDate).slice(0, 10) : undefined;
            return {
              ...m,
              createReminder: true,
              reminderId: r.id,
              reminderTimes: (r.reminderTimes || []).map((t) => String(t).slice(0, 5)),
              reminderFrequency: r.frequencyType,
              customDays: r.customDays || undefined,
              startDate: r.startDate ? String(r.startDate).slice(0, 10) : m.startDate,
              endDate: end,
              hasEndDate: Boolean(end),
              endDateDays: undefined,
            };
          });
        });
      })
      .catch(() => {
        // Không đọc được lịch nhắc: giữ "Không nhắc" để khi lưu không tạo trùng lịch nhắc
      });
    return () => {
      cancelled = true;
    };
  }, [visible, editingRecord?.id]);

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

  /**
   * Đổi ngày khám. Ngày bắt đầu uống thuốc lấy theo ngày khám (kể cả ngày AI đọc từ ảnh), nên khi
   * người dùng sửa ngày khám thì các thuốc đang bắt đầu đúng ngày khám cũ được dời theo cùng số ngày,
   * giữ nguyên số ngày dùng. Thuốc đã được chọn ngày bắt đầu riêng thì giữ nguyên.
   */
  const changeExamDate = (newDate: Date) => {
    const sameDay = (a: Date, b: Date) =>
      a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    const oldDate = examDateObj;
    const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const deltaDays = Math.round((startOf(newDate) - startOf(oldDate)) / 86400000);
    setExamDateObj(newDate);
    if (deltaDays === 0) return;
    const shift = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + deltaDays);

    if (sameDay(medStartDate, oldDate)) {
      setMedStartDate(shift(medStartDate));
      setMedEndDate(shift(medEndDate));
    }
    setMedications((prev) =>
      prev.map((m) => {
        const start = parseLocalDate(m.startDate);
        if (!start || !sameDay(start, oldDate)) return m;
        const end = parseLocalDate(m.endDate);
        return {
          ...m,
          startDate: formatDateISO(shift(start)),
          ...(end ? { endDate: formatDateISO(shift(end)) } : {}),
        };
      })
    );
  };


  // Mở bộ chọn ngày khám
  const openDatePicker = () => {
    setCalMonth(examDateObj.getMonth() + 1);
    setCalYear(examDateObj.getFullYear());
    setPickerModal('examDate');
  };

  // Đính kèm ảnh từ thư viện
  const handlePickImages = async () => {
    try {
      const res = await pickPhotoFromGallery();
      if (res && res.uri) {
        setAttachments((prev) => [...prev, { uri: res.uri }]);
        toast.showSuccess('Đã thêm 1 ảnh tài liệu đính kèm.');
      }
    } catch (e) {
      console.warn('Lỗi chọn ảnh đính kèm:', e);
      toast.showError('Không thể chọn ảnh từ thư viện.');
    }
  };

  // Chụp ảnh đính kèm mới
  const handleTakePhoto = async () => {
    try {
      const res = await takePhotoWithCamera();
      if (res && res.uri) {
        setAttachments((prev) => [...prev, { uri: res.uri }]);
        toast.showSuccess('Đã chụp ảnh tài liệu đính kèm.');
      }
    } catch (e) {
      console.warn('Lỗi chụp ảnh đính kèm:', e);
      toast.showError('Không thể mở máy ảnh chụp tài liệu.');
    }
  };

  const handleRemoveAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  // Nội dung và kết luận của từng ảnh, không bắt buộc nhập
  const updateAttachmentNote = (index: number, field: 'content' | 'conclusion', value: string) => {
    setAttachments((prev) => prev.map((a, i) => (i === index ? { ...a, [field]: value } : a)));
  };

  // Quản lý giờ nhắc uống thuốc (Tương tự AddReminderModal)
  const handleAddMedTime = () => {
    let nextTime = '12:00';
    if (medReminderTimes.length === 1) nextTime = '12:00';
    else if (medReminderTimes.length === 2) nextTime = '18:00';
    else if (medReminderTimes.length === 3) nextTime = '21:00';
    else {
      const last = medReminderTimes[medReminderTimes.length - 1];
      const parts = last.split(':');
      const h = (parseInt(parts[0], 10) + 2) % 24;
      nextTime = `${h < 10 ? '0' : ''}${h}:${parts[1] || '00'}`;
    }
    const updated = [...medReminderTimes, nextTime];
    setMedReminderTimes(updated);
    openMedTimePicker(updated.length - 1, nextTime);
  };

  const handleRemoveMedTime = (index: number) => {
    if (medReminderTimes.length <= 1) {
      toast.showWarning('Lịch nhắc cần ít nhất một khung giờ.');
      return;
    }
    setMedReminderTimes(medReminderTimes.filter((_, i) => i !== index));
  };

  const openMedTimePicker = (index: number, initialTime?: string) => {
    const currentTime = initialTime || medReminderTimes[index] || '08:00';
    const parts = currentTime.split(':');
    setTempMedHour(parts[0] || '08');
    setTempMedMinute(parts[1] || '00');
    setEditingMedRow(null);
    setEditingMedTimeIndex(index);
    setPickerModal('medTimePicker');
  };

  // Giờ nhắc của một thuốc đã có trong bảng (sửa, thêm, bớt)
  const rowReminderTimes = (med: MedicationItem) =>
    med.reminderTimes && med.reminderTimes.length > 0 ? med.reminderTimes : ['08:00', '20:00'];

  const setRowReminderTimes = (row: number, times: string[]) => {
    const sorted = Array.from(new Set(times)).sort();
    setMedications((prev) =>
      prev.map((m, i) =>
        i === row
          ? {
              ...m,
              reminderTimes: sorted,
              timing: {
                morning: sorted.some((t) => t >= '05:00' && t < '11:00'),
                noon: sorted.some((t) => t >= '11:00' && t < '15:00'),
                evening: sorted.some((t) => t >= '15:00'),
              },
            }
          : m
      )
    );
  };

  const openRowTimePicker = (row: number, index: number) => {
    const current = rowReminderTimes(medications[row])[index] || '08:00';
    const parts = current.split(':');
    setTempMedHour(parts[0] || '08');
    setTempMedMinute(parts[1] || '00');
    setEditingMedRow(row);
    setEditingMedTimeIndex(index);
    setPickerModal('medTimePicker');
  };

  const addRowTime = (row: number) => {
    const times = rowReminderTimes(medications[row]);
    // Gợi ý giờ trưa, chiều, tối còn trống; hết thì lấy giờ cuối + 1 tiếng (không quá 23:00)
    let next = ['12:00', '18:00', '21:00', '07:00'].find((t) => !times.includes(t));
    if (!next) {
      const last = [...times].sort()[times.length - 1] || '08:00';
      const h = Math.min(parseInt(last.split(':')[0], 10) + 1, 23);
      next = `${h < 10 ? '0' : ''}${h}:00`;
    }
    const updated = [...times, next];
    setMedications((prev) => prev.map((m, i) => (i === row ? { ...m, reminderTimes: updated } : m)));
    const parts = next.split(':');
    setTempMedHour(parts[0]);
    setTempMedMinute(parts[1]);
    setEditingMedRow(row);
    setEditingMedTimeIndex(updated.length - 1);
    setPickerModal('medTimePicker');
  };

  const removeRowTime = (row: number, index: number) => {
    const times = rowReminderTimes(medications[row]);
    if (times.length <= 1) {
      toast.showWarning('Lịch nhắc cần ít nhất một khung giờ.');
      return;
    }
    setRowReminderTimes(row, times.filter((_, i) => i !== index));
  };

  const toggleMedCustomDay = (day: number) => {
    if (medCustomDays.includes(day)) {
      if (medCustomDays.length <= 1) {
        toast.showWarning('Vui lòng chọn ít nhất một ngày trong tuần.');
        return;
      }
      setMedCustomDays(medCustomDays.filter((d) => d !== day));
    } else {
      setMedCustomDays([...medCustomDays, day].sort());
    }
  };

  const handleSelectMedDuration = (days: number) => {
    const nextEnd = new Date(medStartDate);
    nextEnd.setDate(nextEnd.getDate() + days);
    setMedEndDate(nextEnd);
    setMedEndDateDays(days);
  };

  const toggleMedicationReminder = (index: number) => {
    setMedications((prev) => {
      const copy = [...prev];
      const isCurrentlyActive = copy[index].createReminder !== false;
      copy[index] = {
        ...copy[index],
        createReminder: !isCurrentlyActive,
        reminderTimes: !isCurrentlyActive
          ? (copy[index].reminderTimes && copy[index].reminderTimes.length > 0
            ? copy[index].reminderTimes
            : deriveScheduleFromUsage(copy[index].usageInstructions, copy[index].totalQuantity).reminderTimes)
          : copy[index].reminderTimes,
        reminderFrequency: copy[index].reminderFrequency || 'daily',
      };
      toast.showSuccess(
        !isCurrentlyActive
          ? `Đã bật lịch nhắc cho thuốc: ${copy[index].name}`
          : `Đã tắt lịch nhắc cho thuốc: ${copy[index].name}`
      );
      return copy;
    });
  };

  // Dựng thuốc từ ô nhập tay. Giờ nhắc và số ngày dùng lấy từ "Cách dùng" + "Tổng số lượng"
  // (giống luồng quét đơn), trừ khi người dùng đã tự chọn giờ nhắc / ngày kết thúc.
  const buildManualMedication = (): MedicationItem => {
    const freqLabel = MED_REPEAT_OPTIONS.find((r) => r.key === medFrequencyType)?.label || 'Hàng ngày';
    const usage = medUsage.trim();
    const derived = usage ? deriveScheduleFromUsage(usage, medQuantity.trim()) : null;
    const timesUntouched = medReminderTimes.join(',') === '08:00,20:00';
    const reminderTimes = derived && timesUntouched ? derived.reminderTimes : medReminderTimes;

    const startDate = new Date(medStartDate);
    let hasEndDate = medHasEndDate;
    let endDate: string | undefined = medHasEndDate ? formatDateISO(medEndDate) : undefined;
    let endDateDays = medHasEndDate
      ? Math.max(1, Math.round((medEndDate.getTime() - medStartDate.getTime()) / (1000 * 60 * 60 * 24)))
      : undefined;
    if (!medHasEndDate && derived?.days) {
      const endD = new Date(startDate);
      endD.setDate(endD.getDate() + derived.days - 1);
      hasEndDate = true;
      endDate = formatDateISO(endD);
      endDateDays = derived.days;
    }

    return {
      name: medName.trim(),
      totalQuantity: medQuantity.trim(),
      usageInstructions: usage,
      dosage: 'Theo đơn',
      frequency: derived && timesUntouched ? derived.frequencyLabel : freqLabel,
      timing: derived && timesUntouched ? derived.timing : {
        morning: reminderTimes.some((t) => t.startsWith('06') || t.startsWith('07') || t.startsWith('08') || t.startsWith('09')),
        noon: reminderTimes.some((t) => t.startsWith('11') || t.startsWith('12') || t.startsWith('13')),
        evening: reminderTimes.some((t) => t.startsWith('17') || t.startsWith('18') || t.startsWith('19') || t.startsWith('20') || t.startsWith('21')),
      },
      instructions: medInstructions,
      startDate: formatDateISO(medStartDate),
      endDate,
      createReminder: medCreateReminder,
      // Giữ giờ đã suy ra kể cả khi chưa bật nhắc, để bật sau ở bảng thuốc vẫn đúng giờ
      reminderTimes,
      reminderFrequency: medFrequencyType,
      customDays: medFrequencyType === 'custom' ? medCustomDays : undefined,
      hasEndDate,
      endDateDays,
      enableNotification: medEnableNotification,
    };
  };

  // Thêm thuốc vào đơn
  const handleAddMedication = () => {
    if (!medName.trim()) {
      toast.showWarning('Vui lòng nhập tên thuốc.');
      return;
    }

    if (medCreateReminder && (!medReminderTimes || medReminderTimes.length === 0)) {
      toast.showWarning('Vui lòng thêm ít nhất một khung giờ nhắc uống thuốc.');
      return;
    }

    const newMed = buildManualMedication();

    setMedications([...medications, newMed]);
    setMedName('');
    setMedQuantity('');
    setMedUsage('');
    // Lịch nhắc chung giữ nguyên để thuốc thêm sau cũng dùng chung
  };

  // Tần suất / ngày kết thúc riêng của một thuốc trong bảng
  const openRowPicker = (row: number, kind: 'medRepeat' | 'medEndDate') => {
    setRowPickerTarget(row);
    setPickerModal(kind);
  };
  const openSharedPicker = (kind: 'medRepeat' | 'medEndDate' | 'medStartDate') => {
    setRowPickerTarget(null);
    setPickerModal(kind);
  };
  const updateMedRow = (row: number, patch: Partial<MedicationItem>) => {
    setMedications((prev) => prev.map((m, i) => (i === row ? { ...m, ...patch } : m)));
  };

  const handleRemoveMedication = (index: number) => {
    const next = [...medications];
    next.splice(index, 1);
    setMedications(next);
    setEditingMedDetail(null);
  };

  // Sửa tên / số lượng / cách dùng của một thuốc đã có trong bảng (VD: AI quét đơn đọc sai)
  const startEditMedDetail = (index: number) => {
    const med = medications[index];
    if (!med) return;
    setEditingMedDetail({
      row: index,
      name: med.name || '',
      totalQuantity: med.totalQuantity || '',
      usageInstructions: med.usageInstructions || '',
    });
  };

  const saveEditMedDetail = () => {
    if (!editingMedDetail) return;
    const { row } = editingMedDetail;
    const med = medications[row];
    if (!med) {
      setEditingMedDetail(null);
      return;
    }
    const name = editingMedDetail.name.trim();
    const totalQuantity = editingMedDetail.totalQuantity.trim();
    const usageInstructions = editingMedDetail.usageInstructions.trim();
    if (!name) {
      toast.showWarning('Vui lòng nhập tên thuốc.');
      return;
    }

    const patch: Partial<MedicationItem> = { name, totalQuantity, usageInstructions };
    const scheduleChanged =
      totalQuantity !== (med.totalQuantity || '').trim() ||
      usageInstructions !== (med.usageInstructions || '').trim();

    // Cách dùng / số lượng đổi thì tính lại giờ nhắc và số ngày dùng như lúc quét đơn
    if (scheduleChanged && usageInstructions) {
      const schedule = deriveScheduleFromUsage(usageInstructions, totalQuantity);
      patch.frequency = schedule.frequencyLabel;
      patch.timing = schedule.timing;
      patch.instructions = schedule.instructions;
      patch.reminderTimes = schedule.reminderTimes;
      if (schedule.days) {
        const start = parseLocalDate(med.startDate) || new Date(examDateObj);
        const endD = new Date(start);
        endD.setDate(endD.getDate() + schedule.days - 1);
        patch.hasEndDate = true;
        patch.endDateDays = schedule.days;
        patch.endDate = formatDateISO(endD);
      }
    }

    updateMedRow(row, patch);
    setEditingMedDetail(null);
    toast.showSuccess(
      scheduleChanged && usageInstructions
        ? `Đã cập nhật thuốc ${name} và tính lại lịch nhắc theo cách dùng mới.`
        : `Đã cập nhật thuốc ${name}.`
    );
  };

  const handleScanPrescription = async (source: 'camera' | 'gallery') => {
    try {
      setScanningPrescription(true);
      const photoResult =
        source === 'camera' ? await takePhotoWithCamera() : await pickPhotoFromGallery();

      if (!photoResult) {
        setScanningPrescription(false);
        return;
      }

      // Tự động lưu ảnh chụp đơn thuốc vào tài liệu đính kèm của hồ sơ
      if (photoResult.uri) {
        setAttachments((prev) => {
          if (!prev.some((a) => a.uri === photoResult.uri)) {
            return [...prev, { uri: photoResult.uri }];
          }
          return prev;
        });
      }

      toast.showInfo('Đang nhận diện đơn thuốc & phân tích bằng AI Vision...');

      const scanData = await aiService.scanPrescription({
        imageBase64: photoResult.base64,
        imageUrl: photoResult.uri.startsWith('http') ? photoResult.uri : undefined,
      });

      if (!scanData || !scanData.medications || scanData.medications.length === 0) {
        toast.showError('Không nhận diện được danh sách thuốc từ ảnh. Bạn có thể chụp lại rõ hơn hoặc nhập tay.');
        setScanningPrescription(false);
        return;
      }

      // AI chỉ trả 3 trường: tên thuốc, tổng số lượng, cách dùng.
      // Lịch nhắc (giờ uống, số ngày) được suy ra từ "cách dùng" + "tổng số lượng" để người dùng kiểm tra lại.
      const examDateStr = formatDateISO(examDateObj);
      const newMeds: MedicationItem[] = scanData.medications.map((m) => {
        const schedule = deriveScheduleFromUsage(m.usageInstructions, m.totalQuantity);
        const days = schedule.days;
        const endD = new Date(examDateObj);
        if (days) endD.setDate(endD.getDate() + days - 1);

        return {
          name: m.name,
          totalQuantity: m.totalQuantity || '',
          usageInstructions: m.usageInstructions || '',
          dosage: 'Theo đơn',
          frequency: schedule.frequencyLabel,
          timing: schedule.timing,
          instructions: schedule.instructions,
          startDate: examDateStr,
          hasEndDate: Boolean(days),
          endDateDays: days,
          endDate: days ? formatDateISO(endD) : undefined,
          createReminder: false,
          reminderTimes: schedule.reminderTimes,
          reminderFrequency: 'daily',
          enableNotification: true,
        };
      });

      setMedications((prev) => [...prev, ...newMeds]);

      if (scanData.interactionWarning && scanData.interactionWarning.hasInteraction) {
        setPrescriptionInteraction(scanData.interactionWarning);
      } else {
        setPrescriptionInteraction(null);
      }

      toast.showSuccess(`AI đã đọc ${newMeds.length} thuốc (tên, số lượng, cách dùng). Hãy kiểm tra lại trước khi lưu.`);
    } catch (err: any) {
      console.warn('Lỗi quét đơn thuốc:', err);
      toast.showError(err?.response?.data?.message || 'Không thể quét đơn thuốc bằng AI. Vui lòng thử lại.');
    } finally {
      setScanningPrescription(false);
    }
  };

  const ITEM_HEIGHT = 44;
  const hoursArray = Array.from({ length: 24 }, (_, i) => (i < 10 ? `0${i}` : `${i}`));
  const minutesArray = Array.from({ length: 60 }, (_, i) => (i < 10 ? `0${i}` : `${i}`));

  const renderMedAlarmWheel = () => {
    const handleConfirm = () => {
      if (editingMedRow !== null && editingMedTimeIndex !== null && medications[editingMedRow]) {
        const updated = [...rowReminderTimes(medications[editingMedRow])];
        updated[editingMedTimeIndex] = `${tempMedHour}:${tempMedMinute}`;
        setRowReminderTimes(editingMedRow, updated);
        setEditingMedRow(null);
      } else if (editingMedTimeIndex !== null) {
        const updated = [...medReminderTimes];
        updated[editingMedTimeIndex] = `${tempMedHour}:${tempMedMinute}`;
        setMedReminderTimes(updated);
      }
      setPickerModal(null);
    };

    return (
      <View style={styles.alarmWheelContainer}>
        <Text style={styles.alarmWheelTitle}>Đặt giờ nhắc uống thuốc</Text>

        <View style={styles.alarmWheelBox}>
          <View style={styles.alarmWheelHighlight} pointerEvents="none" />

          {/* Hours Column */}
          <View style={styles.alarmWheelColumn}>
            <WheelColumn
              items={hoursArray}
              value={tempMedHour}
              onChange={setTempMedHour}
              itemHeight={ITEM_HEIGHT}
              itemStyle={styles.alarmWheelItem}
              textStyle={styles.alarmWheelItemText}
              selectedTextStyle={styles.alarmWheelItemTextSelected}
            />
          </View>

          <Text style={styles.alarmWheelSeparator}>:</Text>

          {/* Minutes Column */}
          <View style={styles.alarmWheelColumn}>
            <WheelColumn
              items={minutesArray}
              value={tempMedMinute}
              onChange={setTempMedMinute}
              itemHeight={ITEM_HEIGHT}
              itemStyle={styles.alarmWheelItem}
              textStyle={styles.alarmWheelItemText}
              selectedTextStyle={styles.alarmWheelItemTextSelected}
            />
          </View>
        </View>

        <TouchableOpacity style={styles.confirmAlarmBtn} onPress={handleConfirm}>
          <Text style={styles.confirmAlarmBtnText}>Xác nhận ({tempMedHour}:{tempMedMinute})</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const handleSelectMember = (item: FamilyMember) => {
    setSelectedMember(item);
    setActiveMember(item);
    setPickerModal(null);
  };

  // Quản lý các khoản chi phí y tế nhập kèm (Danh sách lấy đầy đủ từ màn hình Chi phí y tế)
  const EXPENSE_CATEGORIES = [
    { key: 'Khám bệnh', label: '🩺 Khám bệnh' },
    { key: 'Mua thuốc', label: '💊 Mua thuốc' },
    { key: 'Xét nghiệm', label: '🧪 Xét nghiệm' },
    { key: 'Tiền viện phí', label: '🏥 Tiền viện phí' },
    { key: 'Tiêm phòng', label: '💉 Tiêm phòng' },
    { key: 'Thiết bị y tế', label: '🩻 Thiết bị y tế' },
    { key: 'Bảo hiểm', label: '🛡️ Bảo hiểm' },
    { key: 'Khác', label: '📋 Khác' },
  ];

  // Chụp / chọn ảnh hóa đơn → giữ ảnh đính kèm, AI đọc số tiền, loại chi phí, nơi khám để điền sẵn
  const handlePickExpenseReceipt = async (source: 'camera' | 'gallery') => {
    if (scanningReceipt) return;
    const photo = source === 'camera' ? await takePhotoWithCamera() : await pickPhotoFromGallery();
    if (!photo) return;

    setExpReceiptUrl(photo.uri);
    const base64 = photo.base64 || (photo.uri.startsWith('data:') ? photo.uri.split(',')[1] : undefined);
    if (!base64) return;

    setScanningReceipt(true);
    toast.showInfo('Đang đọc hóa đơn bằng AI Vision...');
    try {
      const scan = await aiService.scanReceipt({ imageBase64: base64 });
      if (scan.totalAmount > 0) {
        setExpAmount(scan.totalAmount.toLocaleString('vi-VN'));
      }
      if (scan.category && EXPENSE_CATEGORIES.some((c) => c.key === scan.category)) {
        setExpCategory(scan.category);
      }
      const aiNotes = buildReceiptNotes(scan);
      if (aiNotes) {
        setExpNotes((prev) => (prev.trim() ? prev : aiNotes));
      }
      toast.showSuccess(
        `AI đã điền ${scan.totalAmount.toLocaleString('vi-VN')} VNĐ (${scan.category}). Kiểm tra lại rồi bấm "Thêm khoản chi phí này".`
      );
    } catch (e: any) {
      toast.showError(receiptScanErrorMessage(e));
    } finally {
      setScanningReceipt(false);
    }
  };

  const handleAddExpenseItem = () => {
    const rawVal = expAmount.replace(/[^\d]/g, '');
    const parsedAmount = Number(rawVal);
    if (!rawVal || isNaN(parsedAmount) || parsedAmount <= 0) {
      setFormError('Vui lòng nhập số tiền hợp lệ lớn hơn 0 (VNĐ).');
      return;
    }

    setFormError(null);
    const newItem: MedicalExpenseInputItem = {
      id: String(Date.now() + Math.random()),
      category: expCategory,
      amount: parsedAmount,
      notes: expNotes.trim() || undefined,
      receiptUrl: expReceiptUrl || undefined,
    };

    setExpensesList((prev) => [...prev, newItem]);
    setExpAmount('');
    setExpNotes('');
    setExpReceiptUrl('');
  };

  const handleRemoveExpenseItem = (id: string) => {
    setExpensesList((prev) => prev.filter((item) => item.id !== id));
  };

  // Lưu hồ sơ
  const handleSubmit = async () => {
    setFormError(null);
    if (!selectedMember?.id) {
      setFormError('Vui lòng chọn thành viên nhận hồ sơ.');
      return;
    }
    if (!canOperateMember(selectedMember.id)) {
      setFormError('Chế độ chỉ xem: Bạn không có quyền thao tác trên hồ sơ của thành viên này.');
      return;
    }
    if (!medicalFacility.trim()) {
      setFormError('Vui lòng nhập Cơ sở y tế / Bệnh viện *');
      return;
    }
    // Xét nghiệm / nằm viện / tiêm chủng: lý do được suy ra nếu người dùng để trống
    const autoReason =
      recordType === 'vaccination'
        ? vaccineName.trim()
          ? `Tiêm ${vaccineName.trim()}${vaccineDose ? ` - mũi ${vaccineDose}` : ''}`
          : ''
        : recordType === 'lab_test'
          ? labResults.length > 0
            ? `Xét nghiệm ${labResults.slice(0, 3).map((r) => r.testName).join(', ')}${labResults.length > 3 ? '…' : ''}`
            : 'Xét nghiệm'
          : recordType === 'inpatient'
            ? 'Điều trị nội trú'
            : '';
    const effectiveReason = reasonForVisit.trim() || autoReason;
    if (recordType === 'vaccination' && !vaccineName.trim()) {
      setFormError('Vui lòng nhập Tên vắc-xin *');
      return;
    }
    if (recordType === 'inpatient' && dischargeDate && dischargeDate < examDateObj) {
      setFormError('Ngày ra viện không thể trước ngày vào viện.');
      return;
    }
    const dayKey = (d: Date) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
    if (followUpDate && dayKey(followUpDate) <= dayKey(examDateObj)) {
      setFormError('Ngày hẹn tái khám phải sau ngày khám.');
      return;
    }
    const cleanLabs = labResults.filter((r) => r.testName.trim() && r.resultValue.trim());
    if (recordType === 'lab_test' && cleanLabs.length === 0 && !doctorConclusion.trim()) {
      setFormError('Vui lòng nhập ít nhất 1 chỉ số xét nghiệm hoặc kết luận.');
      return;
    }
    if (!effectiveReason) {
      const fieldName =
        recordType === 're_exam'
          ? 'Tiến triển bệnh / Lý do tái khám'
          : recordType === 'periodic_exam'
            ? 'Nội dung khám định kỳ'
            : recordType === 'vaccination'
              ? 'Tên vắc-xin / Mũi tiêm'
              : recordType === 'lab_test'
                ? 'Tên xét nghiệm / Loại chỉ định'
                : 'Lý do khám / Triệu chứng';
      setFormError(`Vui lòng nhập ${fieldName} *`);
      return;
    }

    const today = new Date();
    today.setHours(23, 59, 59, 999);
    if (examDateObj > today) {
      setFormError('Ngày khám bệnh không thể là ngày trong tương lai.');
      return;
    }

    setLoading(true);
    try {
      const examDateStr = formatDateISO(examDateObj);

      // Tự động gộp thuốc đang nhập dở vào danh sách nếu có
      const finalMedications = [...medications];
      if (medName.trim()) {
        finalMedications.push(buildManualMedication());
      }

      // Tự động gộp khoản chi phí viện phí đang nhập dở vào danh sách nếu có
      const finalExpenses = [...expensesList];
      const rawExpVal = expAmount.replace(/[^\d]/g, '');
      const parsedExpAmt = Number(rawExpVal);
      if (rawExpVal && !isNaN(parsedExpAmt) && parsedExpAmt > 0) {
        finalExpenses.push({
          id: String(Date.now() + Math.random()),
          category: expCategory || 'Khám bệnh',
          amount: parsedExpAmt,
          notes: expNotes.trim() || undefined,
          receiptUrl: expReceiptUrl || undefined,
        });
      }

      const payload = {
        familyMemberId: selectedMember.id,
        medicalFacility: medicalFacility.trim(),
        recordType,
        reasonForVisit: effectiveReason,
        preliminaryDiagnosis: preliminaryDiagnosis.trim() || undefined,
        department: department.trim() || null,
        doctorName: doctorName.trim() || null,
        icdCode: icdCode.trim() || null,
        followUpDate: followUpDate ? formatDateISO(followUpDate) : null,
        admissionDate: recordType === 'inpatient' ? examDateStr : null,
        dischargeDate: recordType === 'inpatient' && dischargeDate ? formatDateISO(dischargeDate) : null,
        details: (() => {
          const vv: any = {};
          (Object.keys(visitVitals) as VitalKey[]).forEach((k) => {
            const n = Number(String(visitVitals[k]).replace(',', '.'));
            if (visitVitals[k] !== '' && Number.isFinite(n)) vv[k] = n;
          });
          const det: any = {};
          if (Object.keys(vv).length) det.visitVitals = vv;
          if (recordType === 'inpatient' && treatmentMethod.trim()) det.treatmentMethod = treatmentMethod.trim();
          if (recordType === 'vaccination' && vaccineName.trim()) {
            det.vaccine = {
              name: vaccineName.trim(),
              disease: vaccineDisease.trim() || undefined,
              doseOrder: Number(vaccineDose) || undefined,
              lotNumber: vaccineLot.trim() || undefined,
              reaction: vaccineReaction.trim() || undefined,
            };
          }
          return Object.keys(det).length ? det : null;
        })(),
        labResults: recordType === 'lab_test' || cleanLabs.length > 0 ? cleanLabs : [],
        doctorConclusion: doctorConclusion.trim() || undefined,
        examinationDate: examDateStr,
        documentImages: attachments.map((a) => ({
          uri: a.uri,
          ...(a.content?.trim() ? { content: a.content.trim() } : {}),
          ...(a.conclusion?.trim() ? { conclusion: a.conclusion.trim() } : {}),
        })),
        prescription: finalMedications.length > 0
          ? {
            prescriptionName: `Đơn thuốc ngày ${examDateStr}`,
            medications: finalMedications.map((m: any) => ({
              name: m.name,
              totalQuantity: (m.totalQuantity || '').trim() || undefined,
              usageInstructions: (m.usageInstructions || '').trim() || undefined,
              dosage: m.dosage || '',
              frequency: m.frequency || 'Hàng ngày',
              timing: m.timing || { morning: true, noon: false, evening: true },
              instructions: m.instructions || 'after_meal',
              startDate: m.startDate || examDateStr,
              endDate: m.endDate || null,
            })),
          }
          : undefined,
        expenses: finalExpenses.map((exp) => ({
          category: exp.category,
          totalAmount: exp.amount,
          notes: exp.notes,
          receiptUrl: exp.receiptUrl,
        })),
      };


      let savedRecordId: string | undefined = editingRecord?.id;
      if (editingRecord) {
        await recordsService.updateMedicalRecord(editingRecord.id, payload);
        toast.showSuccess('Đã cập nhật hồ sơ khám bệnh và chi phí viện phí thành công!');
      } else {
        const created = await recordsService.createMedicalRecord(payload);
        savedRecordId = created?.medicalRecord?.id;
        toast.showSuccess('Đã lưu hồ sơ khám bệnh và chi phí viện phí thành công!');
      }

      // Đồng bộ lịch nhắc uống thuốc với đơn thuốc vừa lưu: tạo mới, sửa giờ / tần suất / ngày, hoặc xoá
      const reminderErrors: string[] = [];
      let reminderChanges = 0;
      const keptReminderIds = new Set<string>();
      for (const med of finalMedications) {
        const wantsReminder = med.createReminder !== false;
        const rawTimes = med.reminderTimes && med.reminderTimes.length > 0 ? med.reminderTimes : ['08:00', '20:00'];
        const formattedTimes = rawTimes.map((t) => (t.length === 5 ? `${t}:00` : t));
        const medStartStr = med.startDate || examDateStr;
        let calculatedEndDate: string | undefined = undefined;
        if (med.endDate) {
          calculatedEndDate = med.endDate;
        } else if (med.hasEndDate && med.endDateDays) {
          const sDate = new Date(medStartStr);
          const endD = new Date(sDate.getTime() + med.endDateDays * 24 * 60 * 60 * 1000);
          calculatedEndDate = formatDateISO(endD);
        }
        const reminderPayload = {
          reminderType: 'medication' as const,
          title: `Nhắc uống thuốc: ${med.name}`,
          notes: [
            // Ghi chú lịch nhắc chỉ cần cách dùng; tổng số lượng của đơn không có ích khi nhắc từng lần uống
            med.usageInstructions ? `Cách dùng: ${med.usageInstructions}` : '',
          ].filter(Boolean).join(' • '),
          frequencyType: med.reminderFrequency || 'daily',
          reminderTimes: formattedTimes,
          startDate: medStartStr,
          customDays: med.customDays,
        };
        try {
          if (med.reminderId && wantsReminder) {
            keptReminderIds.add(med.reminderId);
            await remindersService.updateReminder(med.reminderId, {
              ...reminderPayload,
              endDate: calculatedEndDate ?? null,
              medicalRecordId: savedRecordId,
            });
            reminderChanges++;
          } else if (wantsReminder) {
            await remindersService.createReminder({
              ...reminderPayload,
              familyMemberId: selectedMember.id,
              endDate: calculatedEndDate,
              enableNotification: med.enableNotification !== false,
              medicalRecordId: savedRecordId,
            });
            reminderChanges++;
          }
        } catch (err) {
          console.warn(`Lỗi đồng bộ lịch nhắc cho thuốc ${med.name}:`, err);
          reminderErrors.push(med.name);
        }
      }
      // Thuốc bị xoá khỏi đơn hoặc tắt nhắc: xoá lịch nhắc đã gắn với bệnh án
      for (const reminderId of ownedMedReminderIds) {
        if (keptReminderIds.has(reminderId)) continue;
        try {
          await remindersService.deleteReminder(reminderId);
          reminderChanges++;
        } catch (err) {
          console.warn('Lỗi xoá lịch nhắc uống thuốc cũ:', err);
        }
      }
      if (reminderErrors.length > 0) {
        toast.showWarning(`Chưa cập nhật được lịch nhắc cho: ${reminderErrors.join(', ')}`);
      }
      if (reminderChanges > 0) {
        try {
          await refreshNotifications();
        } catch (e) {
          console.warn('Lỗi làm mới thông báo:', e);
        }
      }

      // Reset form
      setMedicalFacility('');
      setReasonForVisit('');
      setPreliminaryDiagnosis('');
      setDoctorConclusion('');
      setMedications([]);
      setEditingMedDetail(null);
      setAttachments([]);
      setExpensesList([]);
      setExpAmount('');
      setExpNotes('');
      setExpReceiptUrl('');
      onSuccess();
      onClose();
    } catch (e: any) {
      const responseMessage = e?.response?.data?.message;
      const responseDetail = e?.response?.data?.error;
      const fallbackMessage = editingRecord
        ? 'Không thể cập nhật hồ sơ khám bệnh.'
        : 'Không thể tạo hồ sơ khám bệnh.';
      const errorMessage = responseMessage
        ? responseDetail
          ? `${responseMessage} (${responseDetail})`
          : responseMessage
        : fallbackMessage;
      setFormError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  // Render Visual Calendar Picker Matrix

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
            <Text style={styles.navBarTitle}>
              {editingRecord ? 'Sửa bệnh án' : 'Thêm bệnh án'}
            </Text>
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
            ref={formScrollRef}
            style={styles.scrollBody}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {formError ? (
              <View style={styles.formErrorBanner} accessibilityRole="alert">
                <AppIcon name="alert-outline" color="#D97706" style={styles.formErrorIcon} standalone />
                <Text style={styles.formErrorText}>{formError}</Text>
                <TouchableOpacity
                  onPress={() => setFormError(null)}
                  style={styles.formErrorClose}
                  accessibilityLabel="Đóng thông báo lỗi"
                >
                  <AppIcon name="close" style={styles.formErrorCloseText} standalone />
                </TouchableOpacity>
              </View>
            ) : null}

            {/* Quét nhanh (chỉ khi tạo mới & chưa quét) */}
            {!editingRecord && !initialData && onRequestScan ? (
              <TouchableOpacity style={styles.quickScanBtn} onPress={onRequestScan} activeOpacity={0.85}>
                <AppIcon name="camera-outline" style={styles.quickScanIcon} standalone />
                <View style={{ flex: 1 }}>
                  <Text style={styles.quickScanTitle}>Quét giấy tờ để tự điền</Text>
                  <Text style={styles.quickScanSub}>Phiếu khám, đơn thuốc, xét nghiệm, giấy ra viện, phiếu tiêm</Text>
                </View>
                <Text style={styles.chevron}>›</Text>
              </TouchableOpacity>
            ) : null}

            {/* Banner AI đã nhận diện */}
            {initialData ? (
              <View style={styles.ocrNoticeBanner}>
                <Text style={styles.ocrNoticeTitle}>
                  <AppIcon name="star-four-points-outline" /> AI nhận ra: {aiDocLabel || 'Giấy tờ y tế'} · đã điền {aiFilled.size} mục
                </Text>
                <Text style={styles.ocrNoticeSub}>Các ô tô vàng do AI điền. Kiểm tra lại rồi bấm Lưu.</Text>
              </View>
            ) : null}

            {/* Loại bệnh án */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.typeChipRow}>
              {RECORD_TYPE_OPTIONS.map((opt) => (
                <TouchableOpacity
                  key={opt.key}
                  style={[styles.typeChip, recordType === opt.key && styles.typeChipActive]}
                  onPress={() => setRecordType(opt.key)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.typeChipText, recordType === opt.key && styles.typeChipTextActive]}>
                    {withIcons(opt.icon)} {withIcons(opt.label)}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* CHI TIẾT THEO LOẠI */}
            <View style={styles.groupHeaderContainer}>
              <Text style={styles.groupHeaderText}>
                {recordType === 'lab_test'
                  ? 'XÉT NGHIỆM & HẸN TÁI KHÁM'
                  : recordType === 'inpatient'
                    ? 'NẰM VIỆN & HẸN TÁI KHÁM'
                    : recordType === 'vaccination'
                      ? 'MŨI TIÊM & HẸN MŨI TIẾP'
                      : 'NỘI DUNG KHÁM & LỊCH HẸN'}
              </Text>
            </View>
            <View style={styles.cardGroup}>
              <View style={styles.twoColRow}>
                <TouchableOpacity style={styles.halfCol} activeOpacity={0.7} onPress={() => setPickerModal('member')}>
                  <Text style={styles.miniLabel}>Thành viên *</Text>
                  <Text style={styles.rowValueBold} numberOfLines={1}>
                    {selectedMember?.displayName || 'Chọn'} ›
                  </Text>
                </TouchableOpacity>
                <View style={styles.colDivider} />
                <TouchableOpacity
                  style={[styles.halfCol, aiFilled.has('examDate') && styles.aiFilledBox]}
                  activeOpacity={0.7}
                  onPress={openDatePicker}
                >
                  <Text style={styles.miniLabel}>
                    {recordType === 'inpatient' ? 'Ngày vào viện *' : recordType === 'vaccination' ? 'Ngày tiêm *' : recordType === 'lab_test' ? 'Ngày xét nghiệm *' : 'Ngày khám *'}
                  </Text>
                  <Text style={styles.rowValueHighlight}>{formatDateDisplay(examDateObj)}</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.divider} />

              <View style={styles.inputGroupRow}>
                <Text style={styles.rowLabel}>
                  {recordType === 'vaccination' ? 'Nơi tiêm' : recordType === 'lab_test' ? 'Nơi xét nghiệm' : 'Cơ sở y tế / Bệnh viện'} <Text style={styles.asterisk}>*</Text>
                </Text>
                <TextInput
                  style={[styles.textInputFull, aiFilled.has('facility') && styles.aiFilledInput]}
                  placeholder={recordType === 'vaccination' ? 'Trung tâm tiêm chủng VNVC Hoàng Văn Thụ' : 'Bệnh viện Bạch Mai'}
                  placeholderTextColor="#A0AEC0"
                  value={medicalFacility}
                  onChangeText={setMedicalFacility}
                  onFocus={() => setFacilityFocused(true)}
                  // Trễ một chút để kịp nhận lần chạm vào gợi ý trước khi ẩn danh sách
                  onBlur={() => setTimeout(() => setFacilityFocused(false), 200)}
                />
                {facilityFocused && facilitySuggestions.length > 0 ? (
                  <View style={styles.facilitySuggestBox}>
                    {facilitySuggestions.map((f) => (
                      <TouchableOpacity
                        key={f.name}
                        style={styles.facilitySuggestItem}
                        activeOpacity={0.7}
                        onPress={() => {
                          setMedicalFacility(f.name);
                          setFacilityFocused(false);
                        }}
                      >
                        <Text style={styles.facilitySuggestName} numberOfLines={1}>{f.name}</Text>
                        <Text style={styles.facilitySuggestCity} numberOfLines={1}>{f.city}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                ) : null}
              </View>
              <View style={styles.divider} />

              {recordType === 'vaccination' ? (
                <>
                  <View style={styles.inputGroupRow}>
                    <Text style={styles.rowLabel}>Tên vắc-xin <Text style={styles.asterisk}>*</Text></Text>
                    <TextInput
                      style={[styles.textInputFull, aiFilled.has('vaccine') && styles.aiFilledInput]}
                      placeholder="Vaxigrip Tetra, Gardasil 9..."
                      placeholderTextColor="#A0AEC0"
                      value={vaccineName}
                      onChangeText={setVaccineName}
                    />
                  </View>
                  <View style={styles.divider} />
                  <View style={styles.inputGroupRow}>
                    <Text style={styles.rowLabel}>Phòng bệnh</Text>
                    <TextInput
                      style={[styles.textInputFull, aiFilled.has('vaccine') && styles.aiFilledInput]}
                      placeholder="Cúm mùa"
                      placeholderTextColor="#A0AEC0"
                      value={vaccineDisease}
                      onChangeText={setVaccineDisease}
                    />
                  </View>
                  <View style={styles.divider} />
                  <View style={styles.twoColRow}>
                    <View style={styles.halfCol}>
                      <Text style={styles.miniLabel}>Mũi số</Text>
                      <TextInput
                        style={[styles.textInputFull, aiFilled.has('vaccine') && styles.aiFilledInput]}
                        placeholder="1"
                        placeholderTextColor="#A0AEC0"
                        keyboardType="numeric"
                        value={vaccineDose}
                        onChangeText={(v) => setVaccineDose(v.replace(/[^\d]/g, '').slice(0, 2))}
                      />
                    </View>
                    <View style={styles.colDivider} />
                    <View style={styles.halfCol}>
                      <Text style={styles.miniLabel}>Số lô</Text>
                      <TextInput
                        style={[styles.textInputFull, aiFilled.has('vaccine') && styles.aiFilledInput]}
                        placeholder="U1234AB"
                        placeholderTextColor="#A0AEC0"
                        value={vaccineLot}
                        onChangeText={setVaccineLot}
                      />
                    </View>
                  </View>
                  <View style={styles.divider} />
                  <View style={styles.inputGroupRow}>
                    <Text style={styles.rowLabel}>Phản ứng sau tiêm</Text>
                    <TextInput
                      style={styles.textInputFull}
                      placeholder="Sốt nhẹ 37.8°C, đau chỗ tiêm..."
                      placeholderTextColor="#A0AEC0"
                      value={vaccineReaction}
                      onChangeText={setVaccineReaction}
                    />
                  </View>
                  <Text style={styles.fieldHint}>Mũi tiêm sẽ được ghi vào Sổ tiêm chủng của thành viên.</Text>
                </>
              ) : null}

              {recordType === 'lab_test' || recordType === 'periodic_exam' ? (
                <View style={styles.inputGroupRow}>
                  {recordType === 'periodic_exam' ? (
                    <>
                      <Text style={styles.rowLabel}>Kết quả xét nghiệm của lần khám định kỳ</Text>
                      <Text style={styles.fieldHint}>
                        Nhập đủ các chỉ số (đường huyết, mỡ máu, men gan...) để ứng dụng đối chiếu với các lần khám trước.
                      </Text>
                    </>
                  ) : null}
                  {labResults.length > 0 ? (
                    <View style={styles.labHeaderRow}>
                      <Text style={[styles.labHeaderText, { flex: 1.5 }]}>Chỉ số</Text>
                      <Text style={[styles.labHeaderText, { flex: 0.9 }]}>Kết quả</Text>
                      <Text style={[styles.labHeaderText, { flex: 0.8 }]}>Đơn vị</Text>
                      <Text style={[styles.labHeaderText, { flex: 1.1 }]}>Tham chiếu</Text>
                      <View style={{ width: 22 }} />
                    </View>
                  ) : (
                    <Text style={styles.fieldHint}>Chưa có chỉ số. Thêm nhanh từ danh sách hoặc nhập dòng mới.</Text>
                  )}
                  {labResults.map((r, idx) => {
                    const flag = computeLabFlag(r.resultValue, r.referenceRange);
                    const update = (patch: Partial<LabResult>) =>
                      setLabResults((prev) => prev.map((x, i) => (i === idx ? { ...x, ...patch } : x)));
                    return (
                      <View key={idx} style={[styles.labRow, aiFilled.has('labs') && styles.aiFilledBox]}>
                        <TextInput style={[styles.labInput, { flex: 1.5 }]} value={r.testName} placeholder="Tên" placeholderTextColor="#A0AEC0" onChangeText={(v) => update({ testName: v })} />
                        <TextInput
                          style={[styles.labInput, { flex: 0.9 }, flag === 'high' || flag === 'low' ? styles.labValueAbnormal : null]}
                          value={r.resultValue}
                          placeholder="0"
                          placeholderTextColor="#A0AEC0"
                          keyboardType="decimal-pad"
                          onChangeText={(v) => update({ resultValue: v })}
                        />
                        <TextInput style={[styles.labInput, { flex: 0.8 }]} value={r.unit || ''} placeholder="ĐV" placeholderTextColor="#A0AEC0" onChangeText={(v) => update({ unit: v })} />
                        <TextInput style={[styles.labInput, { flex: 1.1 }]} value={r.referenceRange || ''} placeholder="3.9 - 6.4" placeholderTextColor="#A0AEC0" onChangeText={(v) => update({ referenceRange: v })} />
                        <TouchableOpacity
                          onPress={() => setLabResults((prev) => prev.filter((_, i) => i !== idx))}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          style={{ width: 22, alignItems: 'center' }}
                        >
                          <Text style={styles.removeText}>×</Text>
                        </TouchableOpacity>
                        {flag === 'high' || flag === 'low' ? (
                          <Text style={styles.labFlagText}>{labFlagLabel(flag)}</Text>
                        ) : null}
                      </View>
                    );
                  })}
                  <View style={styles.labActionsRow}>
                    <TouchableOpacity
                      style={styles.addTimeChip}
                      onPress={() => setLabResults((prev) => [...prev, { testName: '', resultValue: '', unit: '', referenceRange: '' }])}
                    >
                      <Text style={styles.addTimeChipText}>+ Dòng mới</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.addTimeChip} onPress={() => setShowLabPresets((v) => !v)}>
                      <Text style={styles.addTimeChipText}>{showLabPresets ? 'Ẩn danh sách' : <><AppIcon name="lightning-bolt-outline" />{" Chỉ số hay gặp"}</>}</Text>
                    </TouchableOpacity>
                  </View>
                  {showLabPresets
                    ? COMMON_LAB_TESTS.map((g) => (
                        <View key={g.group} style={{ marginTop: 8 }}>
                          <Text style={styles.miniLabel}>{g.group}</Text>
                          <View style={styles.presetWrap}>
                            {g.tests.map((test) => {
                              const added = labResults.some((r) => r.testName === test.testName);
                              return (
                                <TouchableOpacity
                                  key={test.testName}
                                  style={[styles.presetChip, added && styles.presetChipAdded]}
                                  disabled={added}
                                  onPress={() => setLabResults((prev) => [...prev, { ...test, resultValue: '' }])}
                                >
                                  <Text style={[styles.presetChipText, added && styles.presetChipTextAdded]}>
                                    {added ? <AppIcon name="check" /> : '+ '}
                                    {test.testName}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                        </View>
                      ))
                    : null}
                </View>
              ) : null}

              {recordType === 'inpatient' ? (
                <>
                  <TouchableOpacity
                    style={[styles.cardRow, aiFilled.has('discharge') && styles.aiFilledBox]}
                    activeOpacity={0.7}
                    onPress={() => setPickerModal('dischargeDate')}
                  >
                    <Text style={styles.rowLabel}>Ngày ra viện</Text>
                    <View style={styles.rowRight}>
                      <Text style={styles.rowValueHighlight}>
                        {dischargeDate
                          ? `${formatDateDisplay(dischargeDate)} · ${Math.max(1, Math.round((dischargeDate.getTime() - examDateObj.getTime()) / 86400000))} ngày`
                          : 'Chưa ra viện'}
                      </Text>
                      <Text style={styles.chevron}>›</Text>
                    </View>
                  </TouchableOpacity>
                  <View style={styles.divider} />
                </>
              ) : null}

              {recordType !== 'vaccination' && recordType !== 'lab_test' ? (
                <>
                  <View style={styles.inputGroupRow}>
                    <Text style={styles.rowLabel}>
                      {recordType === 're_exam'
                        ? 'Lý do tái khám / Tiến triển'
                        : recordType === 'periodic_exam'
                          ? 'Nội dung khám định kỳ'
                          : recordType === 'inpatient'
                            ? 'Lý do vào viện'
                            : 'Lý do khám / Triệu chứng'}{' '}
                      {recordType !== 'inpatient' ? <Text style={styles.asterisk}>*</Text> : null}
                    </Text>
                    <TextInput
                      style={[styles.textInputFull, aiFilled.has('reason') && styles.aiFilledInput]}
                      placeholder={recordType === 'periodic_exam' ? 'Khám sức khỏe tổng quát 6 tháng' : 'Đau đầu, sốt nhẹ 2 ngày'}
                      placeholderTextColor="#A0AEC0"
                      value={reasonForVisit}
                      onChangeText={setReasonForVisit}
                    />
                  </View>
                  <View style={styles.divider} />
                  <View style={styles.inputGroupRow}>
                    <Text style={styles.rowLabel}>{recordType === 'inpatient' ? 'Chẩn đoán ra viện' : 'Chẩn đoán'}</Text>
                    <TextInput
                      style={[styles.textInputFull, aiFilled.has('diagnosis') && styles.aiFilledInput]}
                      placeholder="Tăng huyết áp độ 1"
                      placeholderTextColor="#A0AEC0"
                      value={preliminaryDiagnosis}
                      onChangeText={setPreliminaryDiagnosis}
                    />
                  </View>
                  <View style={styles.divider} />
                </>
              ) : null}

              {recordType === 'inpatient' ? (
                <>
                  <View style={styles.inputGroupRow}>
                    <Text style={styles.rowLabel}>Phương pháp điều trị</Text>
                    <TextInput
                      style={[styles.textInputFull, styles.multilineInput, aiFilled.has('treatment') && styles.aiFilledInput]}
                      placeholder="Kháng sinh đường tĩnh mạch 5 ngày, thở oxy..."
                      placeholderTextColor="#A0AEC0"
                      multiline
                      value={treatmentMethod}
                      onChangeText={setTreatmentMethod}
                    />
                  </View>
                  <View style={styles.divider} />
                </>
              ) : null}

              <View style={styles.inputGroupRow}>
                <Text style={styles.rowLabel}>
                  {recordType === 'lab_test'
                    ? 'Kết luận của bác sĩ'
                    : recordType === 'inpatient'
                      ? 'Lời dặn khi ra viện'
                      : recordType === 'vaccination'
                        ? 'Dặn dò theo dõi sau tiêm'
                        : 'Lời dặn / Hướng điều trị'}
                </Text>
                <TextInput
                  style={[styles.textInputFull, styles.multilineInput, aiFilled.has('conclusion') && styles.aiFilledInput]}
                  placeholder={recordType === 'lab_test' ? 'Đường huyết, mỡ máu cao. Khám chuyên khoa nội tiết.' : 'Nghỉ ngơi, uống đủ nước, tái khám nếu còn sốt'}
                  placeholderTextColor="#A0AEC0"
                  multiline
                  numberOfLines={2}
                  value={doctorConclusion}
                  onChangeText={setDoctorConclusion}
                />
              </View>
              <View style={styles.divider} />

              {/* HẸN TÁI KHÁM / MŨI TIẾP → tự tạo lịch nhắc */}
              <View style={aiFilled.has('followUp') && styles.aiFilledBox}>
                <TouchableOpacity style={styles.cardRow} activeOpacity={0.7} onPress={() => setPickerModal('followUpDate')}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowLabel}><AppIcon name="bell-outline" /> {recordType === 'vaccination' ? 'Hẹn mũi tiếp theo' : 'Hẹn tái khám'}</Text>
                    <Text style={styles.fieldHintInline}>
                      {followUpDate ? 'Sẽ tự tạo lịch nhắc lúc 07:30 ngày hẹn' : 'Không có hẹn'}
                    </Text>
                  </View>
                  <View style={styles.rowRight}>
                    <Text style={styles.rowValueHighlight}>{followUpDate ? formatDateDisplay(followUpDate) : 'Chọn ngày'}</Text>
                    {followUpDate ? (
                      <TouchableOpacity onPress={() => setFollowUpDate(null)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                        <Text style={styles.removeText}> ×</Text>
                      </TouchableOpacity>
                    ) : (
                      <Text style={styles.chevron}>›</Text>
                    )}
                  </View>
                </TouchableOpacity>
                <View style={styles.presetWrapPadded}>
                  {(recordType === 'vaccination' ? [30, 60, 180, 365] : [7, 14, 30, 90]).map((days) => (
                    <TouchableOpacity
                      key={days}
                      style={styles.presetChip}
                      onPress={() => setFollowUpDate(new Date(examDateObj.getFullYear(), examDateObj.getMonth(), examDateObj.getDate() + days))}
                    >
                      <Text style={styles.presetChipText}>
                        +{days >= 365 ? '1 năm' : days >= 30 && days % 30 === 0 ? `${days / 30} tháng` : `${days} ngày`}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
              <View style={styles.divider} />
              <View style={styles.attachmentCardBody}>
                <Text style={styles.rowLabel}>Ảnh giấy tờ ({attachments.length})</Text>
                <View style={styles.attachmentActionsRow}>
                  <TouchableOpacity style={styles.attachBtn} onPress={handlePickImages}>
                    <AppIcon name="image-outline" style={styles.attachBtnIcon} standalone />
                    <Text style={styles.attachBtnText}>Thư viện</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.attachBtn, styles.attachCameraBtn]} onPress={handleTakePhoto}>
                    <AppIcon name="camera-outline" style={styles.attachBtnIcon} standalone />
                    <Text style={styles.attachBtnText}>Chụp ảnh</Text>
                  </TouchableOpacity>
                </View>
                {attachments.map((att, idx) => (
                  <View key={`${att.uri}-${idx}`} style={styles.attachmentNoteRow}>
                    <View style={styles.previewThumbContainer}>
                      <Image source={{ uri: att.uri }} style={styles.previewThumbImage} />
                      <TouchableOpacity
                        style={styles.removeThumbBtn}
                        onPress={() => handleRemoveAttachment(idx)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        accessibilityLabel={`Xóa ảnh ${idx + 1}`}
                      >
                        <AppIcon name="close" style={styles.removeThumbText} standalone />
                      </TouchableOpacity>
                    </View>
                    <View style={styles.attachmentNoteFields}>
                      <TextInput
                        style={styles.attachmentNoteInput}
                        placeholder="Nội dung ảnh (không bắt buộc)"
                        placeholderTextColor="#94A3B8"
                        value={att.content || ''}
                        onChangeText={(v) => updateAttachmentNote(idx, 'content', v)}
                        multiline
                        maxLength={500}
                      />
                      <TextInput
                        style={styles.attachmentNoteInput}
                        placeholder="Kết luận (không bắt buộc)"
                        placeholderTextColor="#94A3B8"
                        value={att.conclusion || ''}
                        onChangeText={(v) => updateAttachmentNote(idx, 'conclusion', v)}
                        multiline
                        maxLength={500}
                      />
                    </View>
                  </View>
                ))}
              </View>
            </View>

            {/* GROUP 4: ĐƠN THUỐC KÈM THEO */}
            {isExamType(recordType) || recordType === 'inpatient' || medications.length > 0 ? (
            <>
            <TouchableOpacity style={styles.moreToggle} onPress={() => setShowPrescription((v) => !v)} activeOpacity={0.8}>
              <Text style={styles.moreToggleText}>
                {showPrescription ? '▾' : '▸'}{' '}
                {recordType === 'vaccination'
                  ? 'Thuốc hạ sốt / thuốc kèm theo'
                  : recordType === 'lab_test'
                    ? 'Thuốc chỉ định / kèm theo'
                    : 'Đơn thuốc đính kèm'}
              </Text>
              <Text style={styles.moreToggleSub} numberOfLines={1}>
                Quét đơn thuốc bằng AI, thêm thuốc và lịch nhắc uống ({medications.length})
              </Text>
            </TouchableOpacity>
            {showPrescription ? (
            <View style={styles.cardGroup}>
              <View style={styles.prescriptionSectionCard}>
                {/* BANNER SCAN ĐƠN THUỐC BẰNG AI */}
                <View style={styles.aiScanPrescriptionBanner}>
                  <View style={styles.aiScanHeaderRow}>
                    <View style={styles.aiScanIconBadge}>
                      <AppIcon name="camera-outline" style={styles.aiScanIconText} standalone />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.aiScanTitle}>Quét đơn thuốc bằng AI</Text>
                      <Text style={styles.aiScanSubtitle}>
                        Chụp ảnh đơn thuốc để AI đọc tên thuốc, tổng số lượng & cách dùng, rồi gợi ý lịch nhắc
                      </Text>
                    </View>
                  </View>

                  {scanningPrescription ? (
                    <View style={styles.aiScanLoadingBox}>
                      <ActivityIndicator size="small" color="#2B6CB0" />
                      <Text style={styles.aiScanLoadingText}>AI đang phân tích đơn thuốc & kiểm tra tương tác...</Text>
                    </View>
                  ) : (
                    <View style={styles.aiScanActionsRow}>
                      <TouchableOpacity
                        style={styles.aiScanBtnPrimary}
                        activeOpacity={0.8}
                        onPress={() => handleScanPrescription('camera')}
                      >
                        <Text style={styles.aiScanBtnPrimaryText}><AppIcon name="camera-outline" /> Chụp đơn thuốc</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.aiScanBtnSecondary}
                        activeOpacity={0.8}
                        onPress={() => handleScanPrescription('gallery')}
                      >
                        <Text style={styles.aiScanBtnSecondaryText}><AppIcon name="image-outline" /> Chọn ảnh đơn</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>

                {/* CẢNH BÁO TƯƠNG TÁC THUỐC NẾU CÓ */}
                {prescriptionInteraction && prescriptionInteraction.hasInteraction && (
                  <View
                    style={[
                      styles.interactionWarningBox,
                      prescriptionInteraction.severity === 'critical' || prescriptionInteraction.severity === 'severe'
                        ? styles.interactionBoxCritical
                        : styles.interactionBoxModerate,
                    ]}
                  >
                    <View style={styles.interactionHeaderRow}>
                      <AppIcon name="alert-outline" color="#D97706" style={styles.interactionWarningIcon} standalone />
                      <Text style={styles.interactionWarningTitle}>
                        {prescriptionInteraction.severity === 'critical'
                          ? 'CẢNH BÁO TƯƠNG TÁC THUỐC NGUY HIỂM'
                          : prescriptionInteraction.severity === 'severe'
                            ? 'CẢNH BÁO TƯƠNG TÁC THUỐC NGHIÊM TRỌNG'
                            : 'LƯU Ý KHI DÙNG CHUNG CÁC THUỐC'}
                      </Text>
                      <TouchableOpacity
                        onPress={() => setPrescriptionInteraction(null)}
                        style={styles.closeInteractionBtn}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <AppIcon name="close" style={styles.closeInteractionText} standalone />
                      </TouchableOpacity>
                    </View>
                    <Text style={styles.interactionWarningMsg}>
                      {prescriptionInteraction.warningMessage}
                    </Text>
                    {prescriptionInteraction.clinicalAdvice ? (
                      <Text style={styles.interactionAdviceMsg}>
                        <AppIcon name="lightbulb-on-outline" /> Lời khuyên lâm sàng: {prescriptionInteraction.clinicalAdvice}
                      </Text>
                    ) : null}
                    {(prescriptionInteraction.interactions || []).length > 1 &&
                      (prescriptionInteraction.interactions || []).map((it, idx) => (
                        <Text key={idx} style={styles.interactionAdviceMsg}>
                          {it.severity === 'critical' ? <AppIcon name="circle" color="#DC2626" /> : it.severity === 'severe' ? <AppIcon name="circle" color="#F97316" /> : <AppIcon name="circle" color="#EAB308" />} {it.drugs.join(' + ')}: {it.warning}
                          {it.source === 'ai' ? ' (gợi ý của AI)' : ''}
                        </Text>
                      ))}
                    <Text style={styles.interactionSourceNote}>
                      {(prescriptionInteraction.interactions || []).every((it) => it.source === 'ai')
                        ? 'Nguồn: gợi ý của trợ lý AI, cần hỏi lại dược sĩ hoặc bác sĩ để xác nhận.'
                        : 'Nguồn: danh mục tương tác thuốc đã biết trong ứng dụng'
                          + ((prescriptionInteraction.interactions || []).some((it) => it.source === 'ai') ? ' và gợi ý của trợ lý AI.' : '.')}
                      {' '}Bác sĩ có thể chủ ý kê phối hợp; đây chỉ là lưu ý tham khảo, không tự ý ngừng hay đổi thuốc.
                    </Text>
                  </View>
                )}

                {medications.length > 0 ? (
                  <View style={styles.medTableHeader}>
                    <Text style={[styles.medTableHeaderText, styles.medNameColumn]}>Tên thuốc</Text>
                    <Text style={[styles.medTableHeaderText, styles.medDosageColumn]}>Số lượng · Cách dùng</Text>
                    <Text style={[styles.medTableHeaderText, styles.medReminderColumn]}>Lịch nhắc</Text>
                    <View style={styles.medRemoveColumn} />
                  </View>
                ) : null}

                {medications.map((med, index) => (
                  <React.Fragment key={index}>
                  <View style={styles.medCard}>
                    <TouchableOpacity
                      style={styles.medNameColumn}
                      onPress={() => startEditMedDetail(index)}
                      accessibilityLabel={`Sửa thông tin thuốc ${med.name}`}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.medTitle}>{withIcons(med.name)}</Text>
                      <Text style={styles.medEditHint}>
                        <AppIcon name="pencil-outline" /> Sửa
                      </Text>
                    </TouchableOpacity>
                    <View style={styles.medDosageColumn}>
                      {med.totalQuantity ? <Text style={styles.medSub}>SL: {med.totalQuantity}</Text> : null}
                      {med.usageInstructions ? <Text style={styles.medSub}>{med.usageInstructions}</Text> : null}
                      {!med.totalQuantity && !med.usageInstructions ? <Text style={styles.medSub}>{med.dosage}</Text> : null}
                    </View>
                    <View style={styles.medReminderColumn}>
                        <TouchableOpacity
                          style={[
                            styles.medReminderToggleBtn,
                            med.createReminder !== false ? styles.medReminderToggleActive : styles.medReminderToggleInactive,
                          ]}
                          onPress={() => toggleMedicationReminder(index)}
                          activeOpacity={0.7}
                        >
                          <Text
                            style={[
                              styles.medReminderToggleText,
                              med.createReminder !== false ? styles.medReminderToggleTextActive : styles.medReminderToggleTextInactive,
                            ]}
                          >
                          {med.createReminder !== false ? 'Có lịch nhắc' : 'Không nhắc'}
                          </Text>
                        </TouchableOpacity>

                      {med.createReminder !== false ? (
                        <View style={styles.medReminderBadge}>
                          <View style={styles.medTimeChipRow}>
                            {rowReminderTimes(med).map((t, ti) => (
                              <View key={`${t}-${ti}`} style={styles.medTimeChip}>
                                <TouchableOpacity
                                  onPress={() => openRowTimePicker(index, ti)}
                                  accessibilityLabel={`Sửa giờ nhắc ${t}`}
                                  activeOpacity={0.7}
                                >
                                  <Text style={styles.medTimeChipText}>{t}</Text>
                                </TouchableOpacity>
                                {rowReminderTimes(med).length > 1 ? (
                                  <TouchableOpacity
                                    onPress={() => removeRowTime(index, ti)}
                                    accessibilityLabel={`Bỏ giờ nhắc ${t}`}
                                    hitSlop={{ top: 6, bottom: 6, left: 4, right: 6 }}
                                  >
                                    <Text style={styles.medTimeChipRemove}>×</Text>
                                  </TouchableOpacity>
                                ) : null}
                              </View>
                            ))}
                            <TouchableOpacity
                              style={styles.medTimeAddChip}
                              onPress={() => addRowTime(index)}
                              accessibilityLabel={`Thêm giờ nhắc cho ${med.name}`}
                              activeOpacity={0.7}
                            >
                              <Text style={styles.medTimeAddChipText}>+ Giờ</Text>
                            </TouchableOpacity>
                          </View>
                          <View style={styles.medTimeChipRow}>
                            <TouchableOpacity
                              style={styles.medOptionChip}
                              onPress={() => openRowPicker(index, 'medRepeat')}
                              accessibilityLabel={`Đổi tần suất nhắc của ${med.name}`}
                              activeOpacity={0.7}
                            >
                              <Text style={styles.medReminderBadgeText}>
                                {MED_REPEAT_OPTIONS.find((r) => r.key === (med.reminderFrequency || 'daily'))?.label || 'Hàng ngày'} ›
                              </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={styles.medOptionChip}
                              onPress={() => openRowPicker(index, 'medEndDate')}
                              accessibilityLabel={`Đổi ngày kết thúc nhắc của ${med.name}`}
                              activeOpacity={0.7}
                            >
                              <Text style={styles.medReminderBadgeText}>
                                {med.endDate
                                  ? `Đến ${formatDateDisplay(parseLocalDate(med.endDate) || new Date())}`
                                  : med.endDateDays
                                    ? `${med.endDateDays} ngày`
                                    : 'Liên tục'} ›
                              </Text>
                            </TouchableOpacity>
                          </View>
                          <Text style={styles.medTimeHint}>Bấm để chỉnh riêng cho thuốc này</Text>
                        </View>
                      ) : (
                        // Chưa bật nhắc: vẫn hiện giờ gợi ý suy ra từ cách dùng (VD "sáng 1" → 08:00), chạm để bật
                        <TouchableOpacity
                          style={styles.medNoReminderBadge}
                          onPress={() => toggleMedicationReminder(index)}
                          accessibilityLabel={`Đặt lịch nhắc cho ${med.name}`}
                          activeOpacity={0.7}
                        >
                          <Text style={styles.medNoReminderBadgeText}>
                            {(() => {
                              const suggested = deriveScheduleFromUsage(med.usageInstructions, med.totalQuantity).reminderTimes;
                              return med.usageInstructions?.trim()
                                ? `Gợi ý nhắc: ${suggested.join(', ')}\nChạm để đặt lịch nhắc`
                                : 'Không đặt lịch nhắc';
                            })()}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>

                    <TouchableOpacity onPress={() => handleRemoveMedication(index)} style={styles.removeMedBtn}>
                      <Text style={styles.removeText}>×</Text>
                    </TouchableOpacity>
                  </View>
                  {editingMedDetail?.row === index ? (
                    <View style={styles.medEditPanel}>
                      <Text style={styles.medEditPanelTitle}>Sửa thông tin thuốc</Text>
                      <Text style={styles.subLabel}>Tên thuốc</Text>
                      <TextInput
                        style={styles.textInputInline}
                        value={editingMedDetail.name}
                        onChangeText={(v) => setEditingMedDetail((d) => (d ? { ...d, name: v } : d))}
                        placeholder="VD: Paracetamol 500mg"
                        placeholderTextColor="#A0AEC0"
                        accessibilityLabel="Tên thuốc"
                      />
                      <View style={{ height: 8 }} />
                      <Text style={styles.subLabel}>Tổng số lượng</Text>
                      <TextInput
                        style={styles.textInputInline}
                        value={editingMedDetail.totalQuantity}
                        onChangeText={(v) => setEditingMedDetail((d) => (d ? { ...d, totalQuantity: v } : d))}
                        placeholder="VD: 14 viên"
                        placeholderTextColor="#A0AEC0"
                        accessibilityLabel="Tổng số lượng"
                      />
                      <View style={{ height: 8 }} />
                      <Text style={styles.subLabel}>Cách dùng</Text>
                      <TextInput
                        style={styles.textInputInline}
                        value={editingMedDetail.usageInstructions}
                        onChangeText={(v) => setEditingMedDetail((d) => (d ? { ...d, usageInstructions: v } : d))}
                        placeholder="VD: Uống sáng 1 viên, tối 1 viên sau ăn"
                        placeholderTextColor="#A0AEC0"
                        multiline
                        accessibilityLabel="Cách dùng"
                      />
                      <Text style={styles.medTimeHint}>
                        Đổi cách dùng hoặc số lượng thì giờ nhắc và số ngày dùng sẽ được tính lại.
                      </Text>
                      <View style={styles.medEditActions}>
                        <TouchableOpacity
                          style={[styles.medEditBtn, styles.medEditBtnCancel]}
                          onPress={() => setEditingMedDetail(null)}
                          activeOpacity={0.7}
                        >
                          <Text style={styles.medEditBtnCancelText}>Huỷ</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.medEditBtn, styles.medEditBtnSave]}
                          onPress={saveEditMedDetail}
                          activeOpacity={0.7}
                        >
                          <Text style={styles.medEditBtnSaveText}>Lưu thay đổi</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : null}
                  </React.Fragment>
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
                  <Text style={styles.subLabel}>Tổng số lượng</Text>
                  <TextInput
                    style={styles.textInputInline}
                    placeholder="VD: 14 viên"
                    placeholderTextColor="#A0AEC0"
                    value={medQuantity}
                    onChangeText={setMedQuantity}
                  />

                  <View style={{ height: 8 }} />
                  <Text style={styles.subLabel}>Cách dùng</Text>
                  <TextInput
                    style={styles.textInputInline}
                    placeholder="VD: Uống sáng 1 viên, tối 1 viên sau ăn"
                    placeholderTextColor="#A0AEC0"
                    value={medUsage}
                    onChangeText={setMedUsage}
                    multiline
                  />

                  {/* Lịch nhắc chung: áp dụng cho tất cả thuốc trong đơn, chỉnh riêng từng thuốc ở bảng trên */}
                  <View style={styles.medSwitchRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.medSwitchTitle}>Lịch nhắc uống thuốc cho cả đơn</Text>
                      <Text style={styles.medSwitchSub}>
                        {medications.length > 0
                          ? `Áp dụng cho tất cả ${medications.length} thuốc trong đơn và thuốc thêm sau. Muốn khác cho từng thuốc thì chỉnh ở bảng phía trên.`
                          : 'Áp dụng cho mọi thuốc thêm vào đơn. Muốn khác cho từng thuốc thì chỉnh ở bảng phía trên.'}
                      </Text>
                    </View>
                    <Switch
                      value={medCreateReminder}
                      onValueChange={(v) => {
                        sharedReminderTouched.current = true;
                        setMedCreateReminder(v);
                      }}
                      trackColor={{ false: '#E9E9EA', true: '#34C759' }}
                      thumbColor="#FFFFFF"
                    />
                  </View>

                  {/* Cấu hình Lịch nhắc (Giờ nhắc, Tần suất, Ngày kết thúc, Thông báo) tương tự AddReminderModal */}
                  {medCreateReminder && (
                    <View
                      style={styles.medReminderConfigBox}
                      // Bắt mọi lần chạm / bấm chuột trong khung (kể cả nút con) mà không chặn nút đó
                      onStartShouldSetResponderCapture={() => {
                        sharedReminderTouched.current = true;
                        return false;
                      }}
                    >
                      {/* 1. NGÀY BẮT ĐẦU */}
                      <TouchableOpacity
                        style={styles.cardRowCompact}
                        activeOpacity={0.7}
                        onPress={() => openSharedPicker('medStartDate')}
                      >
                        <Text style={styles.rowLabelCompact}>Ngày bắt đầu uống</Text>
                        <View style={styles.rowRight}>
                          <Text style={styles.rowValueHighlightCompact}>
                            {formatDateDisplay(medStartDate)}
                          </Text>
                          <Text style={styles.chevronCompact}>›</Text>
                        </View>
                      </TouchableOpacity>

                      {/* 2. GIỜ NHẮC (Có nút + Thêm giờ nhắc & ⏰ Time buttons) */}
                      <View style={styles.timeSectionHeader}>
                        <Text style={styles.rowLabelCompact}>Giờ nhắc uống thuốc</Text>
                        <TouchableOpacity onPress={handleAddMedTime} style={styles.addTimeChip}>
                          <Text style={styles.addTimeChipText}>+ Thêm giờ nhắc</Text>
                        </TouchableOpacity>
                      </View>

                      <View style={styles.timeListContainer}>
                        {medReminderTimes.map((timeStr, idx) => (
                          <View key={idx} style={styles.timeItemRow}>
                            <TouchableOpacity
                              style={styles.timePickerButton}
                              onPress={() => openMedTimePicker(idx)}
                            >
                              <AppIcon name="alarm" style={styles.clockIcon} standalone />
                              <Text style={styles.timeItemText}>{timeStr}</Text>
                            </TouchableOpacity>

                            {medReminderTimes.length > 1 && (
                              <TouchableOpacity
                                onPress={() => handleRemoveMedTime(idx)}
                                style={styles.deleteTimeBtn}
                                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                              >
                                <AppIcon name="close" style={styles.deleteTimeText} standalone />
                              </TouchableOpacity>
                            )}
                          </View>
                        ))}
                      </View>

                      {/* 3. TẦN SUẤT & LẶP LẠI */}
                      <TouchableOpacity
                        style={styles.cardRowCompact}
                        activeOpacity={0.7}
                        onPress={() => openSharedPicker('medRepeat')}
                      >
                        <Text style={styles.rowLabelCompact}>Lặp lại</Text>
                        <View style={styles.rowRight}>
                          <Text style={styles.rowValueCompact}>
                            {MED_REPEAT_OPTIONS.find((r) => r.key === medFrequencyType)?.label || 'Hàng ngày'}
                          </Text>
                          <Text style={styles.chevronCompact}>›</Text>
                        </View>
                      </TouchableOpacity>

                      {/* Custom Repeat Days nếu chọn "Tùy chỉnh" */}
                      {medFrequencyType === 'custom' && (
                        <View style={styles.customDaysContainer}>
                          <Text style={styles.subLabelCompact}>Chọn các ngày trong tuần:</Text>
                          <View style={styles.daysRow}>
                            {MED_DAYS_OF_WEEK.map((item) => {
                              const isSelected = medCustomDays.includes(item.day);
                              return (
                                <TouchableOpacity
                                  key={item.day}
                                  style={[styles.dayPill, isSelected && styles.dayPillActive]}
                                  onPress={() => toggleMedCustomDay(item.day)}
                                >
                                  <Text style={[styles.dayPillText, isSelected && styles.dayPillTextActive]}>
                                    {withIcons(item.label)}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                        </View>
                      )}

                      {/* 4. CÓ NGÀY KẾT THÚC (Switch) */}
                      <View style={styles.switchRowCompact}>
                        <View style={{ flex: 1, paddingRight: 8 }}>
                          <Text style={styles.rowLabelCompact}>Có ngày kết thúc</Text>
                          <Text style={styles.switchSubLabelCompact}>
                            {medHasEndDate ? 'Thiết lập ngày kết thúc cho lịch nhắc thuốc' : 'Duy trì liên tục (không có ngày kết thúc)'}
                          </Text>
                        </View>
                        <Switch
                          value={medHasEndDate}
                          onValueChange={(val) => {
                            setMedHasEndDate(val);
                            if (val && medEndDate < medStartDate) {
                              const nEnd = new Date(medStartDate);
                              nEnd.setDate(nEnd.getDate() + 7);
                              setMedEndDate(nEnd);
                            }
                          }}
                          trackColor={{ false: '#E9E9EA', true: '#34C759' }}
                          thumbColor="#FFFFFF"
                        />
                      </View>

                      {medHasEndDate && (
                        <>
                          <TouchableOpacity
                            style={styles.cardRowCompact}
                            activeOpacity={0.7}
                            onPress={() => openSharedPicker('medEndDate')}
                          >
                            <Text style={styles.rowLabelCompact}>Chọn ngày kết thúc</Text>
                            <View style={styles.rowRight}>
                              <Text style={styles.rowValueHighlightCompact}>
                                {formatDateDisplay(medEndDate)}
                              </Text>
                              <Text style={styles.chevronCompact}>›</Text>
                            </View>
                          </TouchableOpacity>

                          <View style={styles.endDateDaysRow}>
                            <Text style={styles.subLabelCompact}>Gợi ý nhanh thời gian liệu trình:</Text>
                            <View style={styles.daysPresetRow}>
                              {[3, 5, 7, 10, 14, 30].map((days) => {
                                const diffDays = Math.round((medEndDate.getTime() - medStartDate.getTime()) / (1000 * 60 * 60 * 24));
                                const isSelected = diffDays === days;
                                return (
                                  <TouchableOpacity
                                    key={days}
                                    style={[styles.dayPresetPill, isSelected && styles.dayPresetPillActive]}
                                    onPress={() => handleSelectMedDuration(days)}
                                  >
                                    <Text style={[styles.dayPresetText, isSelected && styles.dayPresetTextActive]}>
                                      {days} ngày
                                    </Text>
                                  </TouchableOpacity>
                                );
                              })}
                            </View>
                          </View>
                        </>
                      )}

                      {/* 5. BẬT THÔNG BÁO (Switch) */}
                      <View style={styles.switchRowCompact}>
                        <View>
                          <Text style={styles.rowLabelCompact}>Bật thông báo nhắc nhở</Text>
                        </View>
                        <Switch
                          value={medEnableNotification}
                          onValueChange={setMedEnableNotification}
                          trackColor={{ false: '#E9E9EA', true: '#34C759' }}
                          thumbColor="#FFFFFF"
                        />
                      </View>
                    </View>
                  )}

                  <TouchableOpacity style={styles.addMedBtn} onPress={handleAddMedication}>
                    <Text style={styles.addMedBtnText}>+ Thêm vào đơn thuốc</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
            ) : null}

            </>
            ) : null}

            {/* THÊM CHI TIẾT: khoa, bác sĩ, sinh hiệu, ảnh, chi phí */}
            <TouchableOpacity style={styles.moreToggle} onPress={() => setShowMoreDetails((v) => !v)} activeOpacity={0.8}>
              <Text style={styles.moreToggleText}>
                {showMoreDetails ? '▾' : '▸'} Thêm chi tiết
              </Text>
              <Text style={styles.moreToggleSub} numberOfLines={1}>
                Khoa, bác sĩ{isExamType(recordType) ? ', sinh hiệu' : ''}, chi phí ({expensesList.length})
              </Text>
            </TouchableOpacity>

            {showMoreDetails ? (
            <>
            <View style={styles.cardGroup}>
              <View style={styles.twoColRow}>
                <View style={styles.halfCol}>
                  <Text style={styles.miniLabel}>Khoa / Phòng khám</Text>
                  <TextInput
                    style={[styles.textInputFull, aiFilled.has('department') && styles.aiFilledInput]}
                    placeholder="Khoa Tim mạch"
                    placeholderTextColor="#A0AEC0"
                    value={department}
                    onChangeText={setDepartment}
                  />
                </View>
                <View style={styles.colDivider} />
                <View style={styles.halfCol}>
                  <Text style={styles.miniLabel}>Bác sĩ</Text>
                  <TextInput
                    style={[styles.textInputFull, aiFilled.has('doctor') && styles.aiFilledInput]}
                    placeholder="BS. Nguyễn Văn A"
                    placeholderTextColor="#A0AEC0"
                    value={doctorName}
                    onChangeText={setDoctorName}
                  />
                </View>
              </View>
              {recordType === 'lab_test' ? (
                <>
                  <View style={styles.divider} />
                  <View style={styles.inputGroupRow}>
                    <Text style={styles.rowLabel}>Chẩn đoán (nếu có)</Text>
                    <TextInput
                      style={[styles.textInputFull, aiFilled.has('diagnosis') && styles.aiFilledInput]}
                      placeholder="Đái tháo đường type 2"
                      placeholderTextColor="#A0AEC0"
                      value={preliminaryDiagnosis}
                      onChangeText={setPreliminaryDiagnosis}
                    />
                  </View>
                </>
              ) : null}
              {isExamType(recordType) || recordType === 'inpatient' ? (
                <>
                  <View style={styles.divider} />
                  <View style={styles.inputGroupRow}>
                    <Text style={styles.rowLabel}>Sinh hiệu lúc khám</Text>
                    <View style={[styles.vitalsGrid, aiFilled.has('vitals') && styles.aiFilledBox]}>
                      {VITAL_FIELDS.map((f) => (
                        <View key={f.key} style={styles.vitalCell}>
                          <Text style={styles.vitalLabel}>{withIcons(f.label)}</Text>
                          <View style={styles.vitalInputRow}>
                            <TextInput
                              style={styles.vitalInput}
                              keyboardType="decimal-pad"
                              placeholder="—"
                              placeholderTextColor="#A0AEC0"
                              value={visitVitals[f.key]}
                              onChangeText={(v) => setVisitVitals((prev) => ({ ...prev, [f.key]: v.replace(/[^\d.,]/g, '').slice(0, 5) }))}
                            />
                            <Text style={styles.vitalUnit}>{f.unit}</Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  </View>
                </>
              ) : null}
            </View>

            {/* GROUP 5: CHI PHÍ Y TẾ & KHÁM BỆNH (CHO PHÉP NHẬP NHIỀU KHOẢN) */}
            <View style={styles.groupHeaderContainer}>
              <Text style={styles.groupHeaderText}>
                CHI PHÍ Y TẾ {expensesList.length > 0 ? `(${expensesList.length} KHOẢN)` : ''}
              </Text>
            </View>
            <View style={styles.cardGroup}>
              <View style={styles.expenseSectionCard}>
                {/* Danh sách các khoản chi phí đã nhập (Hiển thị dạng dòng nhỏ gọn) */}
                {expensesList.length > 0 ? (
                  <View style={styles.expenseListCompactContainer}>
                    <View style={styles.expenseTableHeader}>
                      <Text style={[styles.expenseTableHeaderText, styles.expenseCategoryColumn]}>Loại chi phí</Text>
                      <Text style={[styles.expenseTableHeaderText, styles.expenseAmountColumn]}>Số tiền</Text>
                      <View style={styles.expenseActionColumn} />
                    </View>
                    {expensesList.map((exp) => (
                      <View key={exp.id} style={styles.expenseItemRowCompact}>
                        <View style={styles.expenseCategoryColumn}>
                          <Text style={styles.expenseCategoryBadgeText}>{exp.category}</Text>
                          {exp.notes ? (
                            <Text style={styles.expenseNotesSubText} numberOfLines={1}>
                              {exp.notes}
                            </Text>
                          ) : null}
                        </View>

                        <Text style={styles.expenseAmountColumn}>
                          {exp.amount.toLocaleString('vi-VN')} VNĐ
                        </Text>

                        {exp.receiptUrl ? (
                          <Image source={{ uri: exp.receiptUrl }} style={styles.expenseReceiptThumbSmall} />
                        ) : null}

                        <TouchableOpacity
                          onPress={() => handleRemoveExpenseItem(exp.id)}
                          style={styles.expenseActionColumn}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <AppIcon name="close" style={styles.removeExpenseChipText} standalone />
                        </TouchableOpacity>
                      </View>
                    ))}

                    <View style={styles.expenseTotalSummaryBar}>
                      <Text style={styles.expenseTotalSummaryLabel}>Tổng chi phí đính kèm:</Text>
                      <Text style={styles.expenseTotalSummaryValue}>
                        {expensesList
                          .reduce((sum, item) => sum + item.amount, 0)
                          .toLocaleString('vi-VN')}{' '}
                        VNĐ
                      </Text>
                    </View>
                  </View>
                ) : null}

                {/* Form nhập chi phí */}
                <View style={styles.inlineExpenseFormBox}>
                  {/* Combobox Loại chi phí & Ô nhập Số tiền (VNĐ) */}
                  <View style={styles.expenseInputDualRow}>
                    <View style={{ flex: 1, marginRight: 6 }}>

                      <TouchableOpacity
                        style={styles.compactDropdownSelect}
                        activeOpacity={0.7}
                        onPress={() => setPickerModal('expenseCategory')}
                      >
                        <Text style={styles.compactDropdownSelectText} numberOfLines={1}>
                          {EXPENSE_CATEGORIES.find((cat) => cat.key === expCategory)?.label || 'Chọn loại chi phí'}
                        </Text>
                        <Text style={styles.compactDropdownChevron}>▼</Text>
                      </TouchableOpacity>
                    </View>

                    <View style={{ flex: 1, marginLeft: 6 }}>
                      <TextInput
                        style={styles.compactNumInput}
                        placeholder="Số tiền (VNĐ) *"
                        placeholderTextColor="#A0AEC0"
                        keyboardType="numeric"
                        value={expAmount}
                        onChangeText={setExpAmount}
                      />
                    </View>
                  </View>

                  {/* Ghi chú thêm */}
                  <View style={{ marginBottom: 10 }}>
                    <TextInput
                      style={styles.compactNumInput}
                      placeholder="Ghi chú"
                      placeholderTextColor="#A0AEC0"
                      value={expNotes}
                      onChangeText={setExpNotes}
                    />
                  </View>

                  {/* Ảnh hóa đơn: chụp hoặc chọn từ thư viện, AI tự đọc và điền */}
                  <View style={{ marginBottom: 10 }}>
                    {expReceiptUrl ? (
                      <View style={[styles.defaultAttachBtn, styles.defaultAttachBtnActive, { marginBottom: 8, justifyContent: 'flex-start' }]}>
                        <Image source={{ uri: expReceiptUrl }} style={styles.defaultAttachThumbImage} />
                        <Text style={[styles.defaultAttachBtnText, styles.defaultAttachBtnTextActive, { flex: 1 }]} numberOfLines={1}>
                          {scanningReceipt ? 'AI đang đọc hóa đơn...' : 'Đã kèm ảnh hóa đơn'}
                        </Text>
                        {scanningReceipt ? (
                          <ActivityIndicator size="small" color="#2563EB" />
                        ) : (
                          <TouchableOpacity onPress={() => setExpReceiptUrl('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                            <AppIcon name="close" style={styles.defaultAttachBtnIcon} standalone />
                          </TouchableOpacity>
                        )}
                      </View>
                    ) : null}
                    <View style={{ flexDirection: 'row' }}>
                      <TouchableOpacity
                        style={[styles.defaultAttachBtn, { flex: 1, marginRight: 6 }, scanningReceipt && styles.disabledBtn]}
                        activeOpacity={0.7}
                        disabled={scanningReceipt}
                        onPress={() => handlePickExpenseReceipt('camera')}
                      >
                        <AppIcon name="camera-outline" style={styles.defaultAttachBtnIcon} standalone />
                        <Text style={styles.defaultAttachBtnText} numberOfLines={1}>Chụp hóa đơn</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.defaultAttachBtn, { flex: 1, marginLeft: 6 }, scanningReceipt && styles.disabledBtn]}
                        activeOpacity={0.7}
                        disabled={scanningReceipt}
                        onPress={() => handlePickExpenseReceipt('gallery')}
                      >
                        <AppIcon name="image-outline" style={styles.defaultAttachBtnIcon} standalone />
                        <Text style={styles.defaultAttachBtnText} numberOfLines={1}>Chọn ảnh</Text>
                      </TouchableOpacity>
                    </View>
                    <Text style={{ fontSize: 11, color: '#64748B', marginTop: 6 }}>
                      AI tự đọc số tiền, loại chi phí và nơi khám từ ảnh hóa đơn.
                    </Text>
                  </View>

                  {/* Nút Thêm khoản chi phí */}
                  <TouchableOpacity
                    style={styles.addExpenseItemBtnFull}
                    onPress={handleAddExpenseItem}
                  >
                    <Text style={styles.addExpenseItemBtnTextFull}>+ Thêm khoản chi phí này</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            </>
            ) : null}

            {/* Submit Button Container */}
            <View style={styles.footerBtnContainer}>
              <TouchableOpacity
                style={[styles.primarySaveBtn, loading && styles.disabledBtn]}
                onPress={handleSubmit}
                activeOpacity={0.8}
                disabled={loading}
              >
                <Text style={styles.primarySaveBtnText}>
                  {loading ? 'Đang lưu...' : 'Lưu bệnh án'}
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
                    {pickerModal === 'expenseCategory' && 'Chọn loại chi phí'}
                    {pickerModal === 'medRepeat' && 'Chọn tần suất lặp lại'}
                    {pickerModal === 'medTimePicker' && 'Đặt giờ nhắc uống thuốc'}
                    {pickerModal === 'medStartDate' && 'Chọn ngày bắt đầu uống thuốc'}
                    {pickerModal === 'medEndDate' && 'Chọn ngày kết thúc uống thuốc'}
                    {pickerModal === 'followUpDate' && (recordType === 'vaccination' ? 'Ngày hẹn mũi tiếp theo' : 'Ngày hẹn tái khám')}
                    {pickerModal === 'dischargeDate' && 'Ngày ra viện'}
                  </Text>
                  <TouchableOpacity onPress={() => setPickerModal(null)}>
                    <Text style={styles.pickerDoneText}>Xong</Text>
                  </TouchableOpacity>
                </View>

                {pickerModal === 'medTimePicker' ? (
                  renderMedAlarmWheel()
                ) : (
                  <ScrollView style={{ maxHeight: 340 }}>
                    {/* Medication Repeat Picker */}
                    {pickerModal === 'medRepeat' &&
                      MED_REPEAT_OPTIONS.map((item) => {
                        const rowMed = rowPickerTarget !== null ? medications[rowPickerTarget] : null;
                        const current = rowMed ? rowMed.reminderFrequency || 'daily' : medFrequencyType;
                        return (
                        <TouchableOpacity
                          key={item.key}
                          style={[
                            styles.pickerOption,
                            current === item.key && styles.pickerOptionActive,
                          ]}
                          onPress={() => {
                            if (rowMed && rowPickerTarget !== null) {
                              updateMedRow(rowPickerTarget, {
                                reminderFrequency: item.key,
                                customDays: item.key === 'custom' ? rowMed.customDays || [...medCustomDays] : undefined,
                              });
                              setRowPickerTarget(null);
                            } else {
                              setMedFrequencyType(item.key);
                            }
                            setPickerModal(null);
                          }}
                        >
                          <Text
                            style={[
                              styles.pickerOptionText,
                              current === item.key && styles.pickerOptionTextActive,
                            ]}
                          >
                            {withIcons(item.label)}
                          </Text>
                          {current === item.key && <AppIcon name="check" style={styles.checkmark} standalone />}
                        </TouchableOpacity>
                        );
                      })}
                  {/* Expense Category Picker */}
                  {pickerModal === 'expenseCategory' &&
                    EXPENSE_CATEGORIES.map((item) => (
                      <TouchableOpacity
                        key={item.key}
                        style={[
                          styles.pickerOption,
                          expCategory === item.key && styles.pickerOptionActive,
                        ]}
                        onPress={() => {
                          setExpCategory(item.key);
                          setPickerModal(null);
                        }}
                      >
                        <Text
                          style={[
                            styles.pickerOptionText,
                            expCategory === item.key && styles.pickerOptionTextActive,
                          ]}
                        >
                          {withIcons(item.label)}
                        </Text>
                        {expCategory === item.key && <AppIcon name="check" style={styles.checkmark} standalone />}
                      </TouchableOpacity>
                    ))}
                  {/* Member Picker */}
                  {pickerModal === 'member' &&
                    operableFamilies.map((item) => (
                      <TouchableOpacity
                        key={item.id}
                        style={[
                          styles.pickerOption,
                          selectedMember?.id === item.id && styles.pickerOptionActive,
                        ]}
                        onPress={() => handleSelectMember(item)}
                      >
                        <Text
                          style={[
                            styles.pickerOptionText,
                            selectedMember?.id === item.id && styles.pickerOptionTextActive,
                          ]}
                        >
                          <AppIcon name="account-outline" /> {item.displayName} ({item.relationship || item.role})
                        </Text>
                        {selectedMember?.id === item.id && (
                          <AppIcon name="check" style={styles.checkmark} standalone />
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
                          {withIcons(item.icon)} {withIcons(item.label)}
                        </Text>
                        {recordType === item.key && <AppIcon name="check" style={styles.checkmark} standalone />}
                      </TouchableOpacity>
                    ))}

                  {/* Exam Date Picker (Visual Calendar Matrix) */}
                  {pickerModal === 'examDate' && (
                    <CalendarPicker
                      value={`${examDateObj.getFullYear()}-${String(examDateObj.getMonth() + 1).padStart(2, '0')}-${String(examDateObj.getDate()).padStart(2, '0')}`}
                      maxDate={formatDateISO(new Date())}
                      onDateChange={(dateStr) => {
                        const parts = dateStr.split('-').map(Number);
                        const selectedDate = new Date(parts[0], parts[1] - 1, parts[2]);
                        const today = new Date();
                        today.setHours(23, 59, 59, 999);
                        if (selectedDate > today) {
                          toast.showWarning('Ngày khám bệnh không thể là ngày trong tương lai.');
                          return;
                        }
                        changeExamDate(selectedDate);
                        setPickerModal(null);
                      }}
                    />
                  )}

                  {/* Medication Start Date Picker */}
                  {pickerModal === 'medStartDate' && (
                    <CalendarPicker
                      value={formatDateISO(medStartDate)}
                      onDateChange={(dateStr) => {
                        const parts = dateStr.split('-').map(Number);
                        const selectedDate = new Date(parts[0], parts[1] - 1, parts[2]);
                        setMedStartDate(selectedDate);
                        if (medEndDate < selectedDate) {
                          const nEnd = new Date(selectedDate);
                          nEnd.setDate(nEnd.getDate() + 7);
                          setMedEndDate(nEnd);
                        }
                        setPickerModal(null);
                      }}
                    />
                  )}

                  {pickerModal === 'followUpDate' && (
                    <CalendarPicker
                      value={formatDateISO(followUpDate || new Date(examDateObj.getTime() + 14 * 86400000))}
                      minDate={formatDateISO(examDateObj)}
                      onDateChange={(dateStr) => {
                        setFollowUpDate(parseLocalDate(dateStr));
                        setPickerModal(null);
                      }}
                    />
                  )}

                  {pickerModal === 'dischargeDate' && (
                    <CalendarPicker
                      value={formatDateISO(dischargeDate || examDateObj)}
                      minDate={formatDateISO(examDateObj)}
                      maxDate={formatDateISO(new Date())}
                      onDateChange={(dateStr) => {
                        setDischargeDate(parseLocalDate(dateStr));
                        setPickerModal(null);
                      }}
                    />
                  )}

                  {/* Medication End Date Picker */}
                  {pickerModal === 'medEndDate' && rowPickerTarget !== null && medications[rowPickerTarget] && (() => {
                    const rowMed = medications[rowPickerTarget];
                    const rowStart = parseLocalDate(rowMed.startDate) || medStartDate;
                    const rowEnd = parseLocalDate(rowMed.endDate);
                    const fallbackEnd = new Date(rowStart);
                    fallbackEnd.setDate(fallbackEnd.getDate() + 7);
                    return (
                      <View>
                        <TouchableOpacity
                          style={[styles.pickerOption, !rowEnd && styles.pickerOptionActive]}
                          onPress={() => {
                            updateMedRow(rowPickerTarget, { endDate: undefined, hasEndDate: false, endDateDays: undefined });
                            setRowPickerTarget(null);
                            setPickerModal(null);
                          }}
                        >
                          <Text style={[styles.pickerOptionText, !rowEnd && styles.pickerOptionTextActive]}>
                            Liên tục (không có ngày kết thúc)
                          </Text>
                        </TouchableOpacity>
                        <CalendarPicker
                          value={formatDateISO(rowEnd || fallbackEnd)}
                          minDate={formatDateISO(rowStart)}
                          onDateChange={(dateStr) => {
                            const picked = parseLocalDate(dateStr);
                            if (!picked || picked < rowStart) {
                              toast.showWarning('Ngày kết thúc không thể trước ngày bắt đầu.');
                              return;
                            }
                            updateMedRow(rowPickerTarget, {
                              endDate: dateStr,
                              hasEndDate: true,
                              endDateDays: undefined,
                            });
                            setRowPickerTarget(null);
                            setPickerModal(null);
                          }}
                        />
                      </View>
                    );
                  })()}

                  {pickerModal === 'medEndDate' && rowPickerTarget === null && (
                    <CalendarPicker
                      value={formatDateISO(medEndDate)}
                      minDate={formatDateISO(medStartDate)}
                      onDateChange={(dateStr) => {
                        const parts = dateStr.split('-').map(Number);
                        const selectedDate = new Date(parts[0], parts[1] - 1, parts[2]);
                        if (selectedDate < medStartDate) {
                          toast.showWarning('Ngày kết thúc không thể trước ngày bắt đầu.');
                          return;
                        }
                        setMedEndDate(selectedDate);
                        setPickerModal(null);
                      }}
                    />
                  )}
                </ScrollView>
              )}
              </View>
            </TouchableWithoutFeedback>
          </TouchableOpacity>
        </Modal>
      )}
    </Modal>
  );
};

const styles = StyleSheet.create({
  quickScanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E6F6F1',
    borderWidth: 1,
    borderColor: '#9FDCC8',
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    gap: 10,
  },
  quickScanIcon: { fontSize: 24 },
  quickScanTitle: { fontSize: 15, fontWeight: '700', color: '#0B6B53' },
  quickScanSub: { fontSize: 12, color: '#3F7F6E', marginTop: 2 },
  typeChipRow: { paddingBottom: 10, gap: 8 },
  typeChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  typeChipActive: { backgroundColor: '#129477', borderColor: '#129477' },
  typeChipText: { fontSize: 13, fontWeight: '600', color: '#475569' },
  typeChipTextActive: { color: '#FFFFFF' },
  twoColRow: { flexDirection: 'row', alignItems: 'stretch' },
  halfCol: { flex: 1, paddingHorizontal: 14, paddingVertical: 10 },
  colDivider: { width: StyleSheet.hairlineWidth, backgroundColor: '#E2E8F0' },
  miniLabel: { fontSize: 12, color: '#64748B', marginBottom: 4, fontWeight: '600' },
  aiFilledInput: { backgroundColor: '#FFF8DB', borderColor: '#F4D46B' },
  aiFilledBox: { backgroundColor: '#FFFBEA' },
  fieldHint: { fontSize: 12, color: '#64748B', paddingHorizontal: 14, paddingBottom: 10 },
  fieldHintInline: { fontSize: 12, color: '#64748B', marginTop: 2 },
  diagnosisRow: { flexDirection: 'row', gap: 8 },
  icdInput: { width: 72, textAlign: 'center' },
  labHeaderRow: { flexDirection: 'row', gap: 4, marginBottom: 4 },
  labHeaderText: { fontSize: 11, color: '#64748B', fontWeight: '700' },
  labRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginBottom: 6, borderRadius: 8 },
  labInput: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 6,
    fontSize: 13,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    minWidth: 0,
  },
  labValueAbnormal: { color: '#C53030', fontWeight: '700', borderColor: '#FEB2B2' },
  labFlagText: { width: '100%', fontSize: 11, color: '#C53030', fontWeight: '700', marginTop: -2, marginLeft: 4 },
  labActionsRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  presetWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  presetWrapPadded: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 14, paddingBottom: 12 },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  presetChipAdded: { backgroundColor: '#E6F6F1', borderColor: '#9FDCC8' },
  presetChipText: { fontSize: 12, color: '#334155', fontWeight: '600' },
  presetChipTextAdded: { color: '#0B6B53' },
  moreToggle: {
    marginTop: 16,
    marginBottom: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
  },
  moreToggleText: { fontSize: 14, fontWeight: '700', color: '#334155' },
  moreToggleSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  vitalsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, borderRadius: 8 },
  vitalCell: { width: '31%', minWidth: 90 },
  vitalLabel: { fontSize: 11, color: '#64748B', marginBottom: 2 },
  vitalInputRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  vitalInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 6,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    minWidth: 0,
  },
  vitalUnit: { fontSize: 11, color: '#94A3B8' },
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
  creationMethodSection: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E5EA',
  },
  creationMethodTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    marginBottom: 6,
  },
  creationMethodRow: {
    flexDirection: 'row',
    gap: 8,
  },
  creationMethodButton: {
    flex: 1,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  creationMethodButtonActive: {
    borderColor: '#0D9488',
    backgroundColor: '#E6F4F1',
  },
  creationMethodButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    textAlign: 'center',
  },
  creationMethodButtonTextActive: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F766E',
    textAlign: 'center',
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
  formErrorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
  },
  formErrorIcon: {
    fontSize: 16,
    marginRight: 8,
  },
  formErrorText: {
    flex: 1,
    color: '#991B1B',
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
  },
  formErrorClose: {
    marginLeft: 8,
    padding: 2,
  },
  formErrorCloseText: {
    color: '#991B1B',
    fontSize: 14,
    fontWeight: '700',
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
  facilitySuggestBox: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  facilitySuggestItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  facilitySuggestName: { flex: 1, fontSize: 14, color: '#0F172A' },
  facilitySuggestCity: { fontSize: 12, color: '#64748B', maxWidth: 110 },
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
  attachmentNoteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 10,
  },
  attachmentNoteFields: {
    flex: 1,
    gap: 6,
    marginTop: 6,
  },
  attachmentNoteInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 13,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    minHeight: 34,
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
    alignItems: 'flex-start',
    backgroundColor: '#FFFFFF',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  medTableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  medTableHeaderText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
  },
  medNameColumn: {
    flex: 1.15,
    paddingRight: 6,
  },
  medDosageColumn: {
    flex: 0.9,
    paddingRight: 6,
  },
  medReminderColumn: {
    flex: 1.35,
    paddingRight: 4,
  },
  medRemoveColumn: {
    width: 24,
  },
  medTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  medEditHint: {
    fontSize: 11,
    fontWeight: '600',
    color: '#2563EB',
    marginTop: 4,
  },
  medEditPanel: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    padding: 12,
    marginVertical: 8,
  },
  medEditPanelTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 8,
  },
  medEditActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 10,
  },
  medEditBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    marginLeft: 8,
  },
  medEditBtnCancel: {
    backgroundColor: '#F1F5F9',
  },
  medEditBtnCancelText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  medEditBtnSave: {
    backgroundColor: '#2563EB',
  },
  medEditBtnSaveText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  medReminderToggleBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  medReminderToggleActive: {
    backgroundColor: '#ECFDF5',
    borderColor: '#10B981',
  },
  medReminderToggleInactive: {
    backgroundColor: '#F1F5F9',
    borderColor: '#CBD5E1',
  },
  medReminderToggleText: {
    fontSize: 10,
    fontWeight: '700',
  },
  medReminderToggleTextActive: {
    color: '#059669',
  },
  medReminderToggleTextInactive: {
    color: '#64748B',
  },
  medNoReminderBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  medNoReminderBadgeText: {
    fontSize: 11,
    fontWeight: '500',
    color: '#64748B',
  },
  removeMedBtn: {
    width: 24,
    alignItems: 'center',
    paddingVertical: 0,
  },
  rowValueHighlightCompact: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  switchSubLabelCompact: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  medSub: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 18,
  },
  medReminderBadge: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  medReminderBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#2563EB',
  },
  medTimeChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginBottom: 3,
  },
  medTimeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#93C5FD',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  medTimeChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  medTimeChipRemove: {
    fontSize: 13,
    fontWeight: '700',
    color: '#94A3B8',
  },
  medTimeAddChip: {
    borderWidth: 1,
    borderColor: '#93C5FD',
    borderStyle: 'dashed',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  medTimeAddChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#2563EB',
  },
  medOptionChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  medTimeHint: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 2,
  },
  instructionBtnGroupRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 4,
    marginBottom: 8,
  },
  instructionBtnChip: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingVertical: 6,
    alignItems: 'center',
  },
  instructionBtnChipActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#3B82F6',
  },
  instructionBtnChipText: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '500',
  },
  instructionBtnChipTextActive: {
    color: '#2563EB',
    fontWeight: '700',
  },
  reminderToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 6,
  },
  reminderCheckboxBox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  reminderCheckboxBoxActive: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  reminderCheckboxIcon: {
    fontSize: 12,
    color: 'transparent',
    fontWeight: '800',
  },
  reminderCheckboxIconActive: {
    color: '#FFFFFF',
  },
  reminderToggleLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1E293B',
  },
  sessionChipsContainer: {
    backgroundColor: '#FFFFFF',
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 6,
  },
  sessionChipsRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 4,
  },
  sessionChip: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderRadius: 6,
    paddingVertical: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sessionChipActive: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
  },
  sessionChipText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  sessionChipTextActive: {
    color: '#D97706',
    fontWeight: '700',
  },
  removeText: {
    fontSize: 24,
    lineHeight: 24,
    color: '#EF4444',
    fontWeight: '400',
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
  expenseSectionCard: {
    padding: 12,
  },
  expenseListCompactContainer: {
    marginBottom: 10,
  },
  expenseTableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  expenseTableHeaderText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
  },
  expenseItemRowCompact: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FFFFFF',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  expenseCategoryColumn: {
    flex: 1.3,
    paddingRight: 6,
  },
  expenseCategoryBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
  },
  expenseAmountColumn: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: '#166534',
    paddingRight: 4,
  },
  expenseNotesSubText: {
    fontSize: 11,
    color: '#475569',
    marginTop: 2,
  },
  expenseReceiptThumbSmall: {
    width: 28,
    height: 28,
    borderRadius: 4,
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  expenseActionColumn: {
    width: 28,
    alignItems: 'center',
    paddingVertical: 0,
  },
  removeExpenseChipBtn: {
    padding: 4,
  },
  removeExpenseChipText: {
    fontSize: 14,
    color: '#EF4444',
    fontWeight: 'bold',
  },
  expenseTotalSummaryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    marginTop: 4,
  },
  expenseTotalSummaryLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#166534',
  },
  expenseTotalSummaryValue: {
    fontSize: 14,
    fontWeight: '800',
    color: '#15803D',
  },
  inlineExpenseFormBox: {
    backgroundColor: '#FAFAFA',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  compactDropdownSelect: {
    height: 36,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  compactDropdownSelectText: {
    fontSize: 13,
    color: '#0F172A',
    fontWeight: '500',
    flex: 1,
  },
  compactDropdownChevron: {
    fontSize: 10,
    color: '#64748B',
    marginLeft: 4,
  },
  expenseInputDualRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  subLabelCompact: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    marginBottom: 2,
  },
  compactNumInput: {
    height: 36,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 8,
    fontSize: 13,
    color: '#0F172A',
  },
  defaultAttachBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderStyle: 'dashed',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  defaultAttachBtnActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#3B82F6',
    borderStyle: 'solid',
  },
  defaultAttachBtnIcon: {
    fontSize: 16,
    marginRight: 6,
  },
  defaultAttachThumbImage: {
    width: 22,
    height: 22,
    borderRadius: 4,
    marginRight: 8,
  },
  defaultAttachBtnText: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '500',
  },
  defaultAttachBtnTextActive: {
    color: '#2563EB',
    fontWeight: '600',
  },
  addExpenseItemBtnFull: {
    backgroundColor: '#16A34A',
    borderRadius: 8,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addExpenseItemBtnTextFull: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  medSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginVertical: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  medSwitchTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  medSwitchSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  medReminderConfigBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    marginBottom: 8,
  },
  timeSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  rowLabelCompact: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  addTimeChip: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  addTimeChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563EB',
  },
  timeListContainer: {
    gap: 6,
    marginBottom: 8,
  },
  timeItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  timePickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  clockIcon: {
    fontSize: 14,
    marginRight: 6,
  },
  timeItemText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  deleteTimeBtn: {
    padding: 4,
  },
  deleteTimeText: {
    fontSize: 13,
    color: '#EF4444',
    fontWeight: '700',
  },
  cardRowCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  rowValueCompact: {
    fontSize: 12,
    fontWeight: '600',
    color: '#2563EB',
  },
  chevronCompact: {
    fontSize: 14,
    color: '#94A3B8',
    marginLeft: 4,
  },
  customDaysContainer: {
    marginBottom: 8,
  },
  daysRow: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 4,
  },
  dayPill: {
    flex: 1,
    height: 32,
    borderRadius: 6,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  dayPillActive: {
    backgroundColor: '#3B82F6',
    borderColor: '#2563EB',
  },
  dayPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  dayPillTextActive: {
    color: '#FFFFFF',
  },
  switchRowCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  endDateDaysRow: {
    marginBottom: 8,
  },
  daysPresetRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 4,
  },
  dayPresetPill: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    paddingVertical: 5,
    borderRadius: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  dayPresetPillActive: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
  },
  dayPresetText: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '600',
  },
  dayPresetTextActive: {
    color: '#D97706',
    fontWeight: '700',
  },
  alarmWheelContainer: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    alignItems: 'center',
  },
  alarmWheelTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 12,
  },
  alarmWheelBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 180,
    width: '100%',
    position: 'relative',
  },
  alarmWheelHighlight: {
    position: 'absolute',
    left: 20,
    right: 20,
    top: 68,
    height: 44,
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  alarmWheelColumn: {
    height: 180,
    width: 70,
    alignItems: 'center',
  },
  alarmWheelItem: {
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  alarmWheelItemText: {
    fontSize: 18,
    color: '#94A3B8',
  },
  alarmWheelItemTextSelected: {
    fontSize: 22,
    fontWeight: '700',
    color: '#2563EB',
  },
  alarmWheelSeparator: {
    fontSize: 24,
    fontWeight: '700',
    color: '#0F172A',
    marginHorizontal: 12,
  },
  confirmAlarmBtn: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 16,
    width: '100%',
    alignItems: 'center',
  },
  confirmAlarmBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },

  // AI Scan Prescription Banner Styles
  aiScanPrescriptionBanner: {
    backgroundColor: '#F0F9FF',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#BAE6FD',
    padding: 14,
    marginBottom: 16,
  },
  aiScanHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  aiScanIconBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#E0F2FE',
    justifyContent: 'center',
    alignItems: 'center',
  },
  aiScanIconText: {
    fontSize: 20,
  },
  aiScanTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0369A1',
  },
  aiScanSubtitle: {
    fontSize: 12,
    color: '#0284C7',
    marginTop: 2,
    lineHeight: 16,
  },
  aiScanActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  aiScanBtnPrimary: {
    flex: 1,
    backgroundColor: '#0284C7',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0284C7',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 2,
  },
  aiScanBtnPrimaryText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  aiScanBtnSecondary: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#BAE6FD',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiScanBtnSecondaryText: {
    color: '#0369A1',
    fontSize: 13,
    fontWeight: '600',
  },
  aiScanLoadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 12,
    paddingVertical: 8,
    backgroundColor: '#E0F2FE',
    borderRadius: 8,
  },
  aiScanLoadingText: {
    fontSize: 13,
    color: '#0369A1',
    fontWeight: '600',
  },

  // Drug Interaction Box Styles
  interactionWarningBox: {
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1.5,
  },
  interactionBoxCritical: {
    backgroundColor: '#FEF2F2',
    borderColor: '#F87171',
  },
  interactionBoxModerate: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FCD34D',
  },
  interactionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  interactionWarningIcon: {
    fontSize: 18,
  },
  interactionWarningTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#991B1B',
  },
  closeInteractionBtn: {
    padding: 4,
  },
  closeInteractionText: {
    fontSize: 14,
    color: '#64748B',
    fontWeight: '700',
  },
  interactionWarningMsg: {
    fontSize: 13,
    color: '#7F1D1D',
    lineHeight: 18,
    fontWeight: '500',
  },
  interactionAdviceMsg: {
    fontSize: 12,
    color: '#9A3412',
    lineHeight: 17,
    marginTop: 6,
    fontWeight: '600',
  },
  interactionSourceNote: {
    fontSize: 11,
    color: '#78716C',
    lineHeight: 16,
    marginTop: 8,
    fontStyle: 'italic',
  },
});
