export type StandardRelationship = 'Ông' | 'Bà' | 'Bố' | 'Mẹ' | 'Con' | 'Cháu' | 'Chắt' | string;
export const STANDARD_RELATIONSHIPS: StandardRelationship[] = ['Ông', 'Bà', 'Bố', 'Mẹ', 'Con', 'Cháu', 'Chắt'];

export type UserRole = 'owner' | 'caregiver' | 'deputy' | 'monitored_member' | 'member';
export type GlucoseState = 'fasting' | 'before_meal' | 'after_meal' | 'before_sleep' | 'random' | 'other';
export type WarningLevel = 'normal' | 'warning' | 'danger';
export type RecordType = 'new_exam' | 're_exam' | 'periodic_exam' | 'vaccination' | 'lab_test' | 'inpatient';

/** Sinh hiệu đo lúc khám (ghi trên phiếu khám) */
export interface VisitVitals {
  pulse?: number | null;
  systolicBp?: number | null;
  diastolicBp?: number | null;
  temperature?: number | null;
  weight?: number | null;
  spo2?: number | null;
}

export interface MedicalRecordDetails {
  visitVitals?: VisitVitals;
  treatmentMethod?: string;
  vaccine?: { name?: string; disease?: string; doseOrder?: number; lotNumber?: string; reaction?: string };
}
export type ReminderType = 'medication' | 'appointment' | 'checkup' | 'vital_check' | 'vaccination' | 'buy_medicine' | 'other';
export type FrequencyType = 'none' | 'daily' | 'weekly' | 'monthly' | 'custom';
export type ReminderStatus = 'pending' | 'completed' | 'skipped';

/** Tài khoản người dùng (khớp model User ở backend). */
export interface UserProfile {
  id: string;
  fullName: string;
  email?: string | null;
  phone?: string | null;
  dateOfBirth?: string | null;
  gender?: 'male' | 'female' | 'other' | null;
  bloodType?: string | null;
  height?: number | null;
  weight?: number | null;
  allergies?: string | null;
  underlyingConditions?: string | null;
  emergencyPhone?: string | null;
  emergencyContactName?: string | null;
  avatarUrl?: string | null;
  isVerified?: boolean;
  createdAt?: string;
}

/** Nhóm gia đình (khớp model Family). */
export interface Family {
  id: string;
  name: string;
  inviteCode: string;
  createdBy: string;
  createdAt: string;
}

/** Hồ sơ thành viên trong nhóm (khớp model FamilyMember). familyId = null khi chưa vào nhóm. */
export interface FamilyMember {
  id: string;
  familyId: string | null;
  userId: string | null;
  displayName: string;
  role: UserRole;
  isDependent: boolean;
  managedBy: string | null;
  managerIds: string[];
  relationship: string | null;
  dateOfBirth: string | null;
  joinedAt?: string;
  vaccineHiddenDiseases?: string[];
  avatarUrl?: string | null;
  familyName?: string | null;
  inviteCode?: string | null;
  managerName?: string | null;
}

/** Lần đo sinh hiệu (khớp model VitalSign). */
export interface VitalSign {
  id: string;
  familyMemberId: string;
  recordedBy?: string | null;
  recorderName?: string | null;
  systolicBp?: number | null;
  diastolicBp?: number | null;
  bloodGlucose?: number | null;
  glucoseState?: GlucoseState | null;
  heartRate?: number | null;
  temperature?: number | null;
  spo2?: number | null;
  height?: number | null;
  weight?: number | null;
  bmi?: number | null;
  customVitalName?: string | null;
  customVitalValue?: string | null;
  warningLevel: WarningLevel;
  notes?: string | null;
  measuredAt: string;
}

/** Thuốc trong đơn (khớp model Medication) kèm các trường của form tạo lịch nhắc. */
export interface MedicationItem {
  id?: string;
  prescriptionId?: string;
  name: string;
  dosage: string;
  frequency: string;
  timing: { morning: boolean; noon: boolean; evening: boolean } | string;
  instructions: 'before_meal' | 'after_meal' | 'with_meal';
  /** Tổng số lượng kê trong đơn, VD "14 viên" */
  totalQuantity?: string | null;
  /** Cách dùng ghi trong đơn */
  usageInstructions?: string | null;
  startDate?: string;
  endDate?: string | null;
  createReminder?: boolean;
  reminderTimes?: string[];
  reminderFrequency?: FrequencyType;
  customDays?: number[];
  hasEndDate?: boolean;
  endDateDays?: number;
  enableNotification?: boolean;
  /** Lịch nhắc uống thuốc đã lưu cho thuốc này (khi sửa bệnh án) */
  reminderId?: string;
}

/** Đơn thuốc (khớp model Prescription). */
export interface Prescription {
  id: string;
  medicalRecordId?: string;
  prescriptionName?: string;
  medications: MedicationItem[];
}

/** Ảnh giấy tờ đính kèm bệnh án. */
export type DocumentImage = string | { uri: string; content?: string; conclusion?: string };

/** Lần khám / bệnh án (khớp model MedicalRecord). */
export interface MedicalRecord {
  id: string;
  familyMemberId: string;
  recordedBy?: string;
  recorderName?: string | null;
  medicalFacility: string;
  recordType: RecordType;
  reasonForVisit: string;
  preliminaryDiagnosis?: string | null;
  doctorConclusion?: string | null;
  documentImages?: DocumentImage[];
  examinationDate: string;
  department?: string | null;
  doctorName?: string | null;
  icdCode?: string | null;
  followUpDate?: string | null;
  admissionDate?: string | null;
  dischargeDate?: string | null;
  details?: MedicalRecordDetails | null;
  prescriptions?: Prescription[];
  expenses?: MedicalExpense[];
  labResults?: LabResult[];
  createdAt?: string;
}

/** Một chỉ số xét nghiệm đã lưu (khớp model LabResult). */
export interface LabResult {
  id?: string;
  medicalRecordId?: string;
  testName: string;
  resultValue: string;
  unit?: string | null;
  referenceRange?: string | null;
  flag?: 'high' | 'low' | 'normal' | null;
}

/** Lịch sử xác nhận một lần nhắc (khớp model ReminderLog). */
export interface ReminderLog {
  id: string;
  reminderId: string;
  scheduledTime: string;
  status: ReminderStatus;
  actionTime: string | null;
}

/** Lịch nhắc (khớp model Reminder). */
export interface Reminder {
  id: string;
  familyMemberId: string;
  createdBy?: string | null;
  creatorName?: string | null;
  medicalRecordId?: string | null;
  reminderType: ReminderType;
  title: string;
  notes?: string | null;
  frequencyType: FrequencyType;
  reminderTimes: string[];
  customDays?: number[] | null;
  startDate?: string | null;
  endDate?: string | null;
  isActive: boolean;
  createdAt: string;
  recentLogs?: ReminderLog[];
}

/** Thuốc trong lộ trình điều trị (khớp model TreatmentMedication). */
export interface TreatmentMedication {
  id?: string;
  roadmapId?: string;
  name: string;
  dosage: string;
  timing: { morning?: string; noon?: string; afternoon?: string; evening?: string; bedtime?: string } | string;
  instructions: 'before_meal' | 'after_meal' | 'with_meal' | 'before_sleep';
  advanceAlertMinutes?: number;
}

export interface CycleStatus {
  hasCycle: boolean;
  isTodayActiveDosing: boolean;
  currentDayInCycle: number;
  totalCycleDays: number;
  phase: 'on' | 'off' | 'regular' | 'completed' | 'not_started';
  message: string;
}

/** Lộ trình điều trị dài ngày (khớp model TreatmentRoadmap). */
export interface TreatmentRoadmap {
  id: string;
  familyMemberId: string;
  createdBy?: string | null;
  creatorName?: string | null;
  title: string;
  diagnosis?: string | null;
  startDate: string;
  endDate: string;
  cycleDaysOn?: number;
  cycleDaysOff?: number;
  status: 'active' | 'completed' | 'paused';
  notes?: string | null;
  medications?: TreatmentMedication[];
  cycleStatus?: CycleStatus;
  progressPercent?: number;
  createdAt?: string;
}

/** Một mũi tiêm trong sổ tiêm chủng (khớp model VaccineSchedule). */
export interface VaccineScheduleItem {
  id: string;
  familyMemberId: string;
  memberName?: string;
  medicalRecordId?: string | null;
  catalogTemplateId?: string | null;
  vaccineName: string;
  diseasePrevented: string;
  doseOrder: number;
  doseName: string;
  targetAgeMonths?: number | null;
  targetAgeGroup?: string | null;
  scheduledDate: string;
  status: 'completed' | 'upcoming' | 'overdue' | 'scheduled' | 'booster' | 'skipped';
  administeredDate?: string | null;
  administeredLocation?: string | null;
  batchNumber?: string | null;
  notes?: string | null;
  advanceAlertDays?: number;
  recurrenceMonths?: number | null;
  isCustom?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

/** Response khi lấy sổ tiêm của một thành viên. */
export interface VaccineScheduleResponse {
  vaccines: VaccineScheduleItem[];
  hasProfile?: boolean;
  needsBirthDate: boolean;
  /** Các bệnh (tên viết thường) người dùng đã bỏ theo dõi. */
  hiddenDiseases?: string[];
  memberName?: string;
  /** Ngày sinh từ hồ sơ tài khoản hoặc hồ sơ phụ thuộc, để người dùng xác nhận. */
  birthDate?: string | null;
  message?: string;
}

/** Khoản chi y tế (khớp model MedicalExpense). */
export interface MedicalExpense {
  id: string;
  familyMemberId: string;
  medicalRecordId?: string | null;
  category?: string;
  consultationFee: number;
  labTestFee: number;
  medicineFee: number;
  insuranceCovered?: number;
  totalAmount: number;
  expenseDate: string;
  notes?: string | null;
  receiptUrl?: string | null;
  /** Tên thành viên (khi lấy theo cả gia đình). */
  memberName?: string | null;
  /** Thông tin lần khám nếu khoản chi lấy từ bệnh án. */
  recordFacility?: string | null;
  recordType?: string | null;
  recordReason?: string | null;
  recordDiagnosis?: string | null;
  recordDate?: string | null;
}

export interface ExpenseTotals {
  totalConsultation: number;
  totalLabTests: number;
  totalMedicine: number;
  totalAmount: number;
}

export interface MemberExpenseCategoryItem {
  category: string;
  total: number;
  count: number;
}

export interface MemberExpenseBreakdownItem {
  memberId: string;
  displayName: string;
  memberTotal: number;
}

export interface FamilyExpenseStats {
  overall: ExpenseTotals;
  memberBreakdown: MemberExpenseBreakdownItem[];
  categoryBreakdown?: MemberExpenseCategoryItem[];
  allExpenses?: MedicalExpense[];
}

export type ScannedDocumentType = 'exam' | 'prescription' | 'lab_test' | 'discharge' | 'vaccination';

/** Kết quả AI quét giấy tờ y tế: chỉ chứa nhóm trường đúng với loại giấy tờ nhận diện được */
export interface OCRResultData {
  documentType?: ScannedDocumentType;
  documentTypeLabel?: string;
  recordType?: RecordType;
  medicalFacility?: string;
  department?: string;
  doctorName?: string;
  reasonForVisit?: string;
  preliminaryDiagnosis?: string;
  icdCode?: string;
  doctorConclusion?: string;
  examinationDate?: string;
  followUpDate?: string;
  visitVitals?: VisitVitals;
  medications?: (Partial<MedicationItem> & { name: string })[];
  labResults?: LabResult[];
  admissionDate?: string;
  dischargeDate?: string;
  treatmentMethod?: string;
  vaccine?: { name?: string; disease?: string; doseOrder?: number; lotNumber?: string };
  /** Ảnh vừa quét, để tự đính kèm vào bệnh án */
  scannedImageUri?: string;
  isSample?: boolean;
}

export interface AIAgentAction {
  tool: string;
  ok: boolean;
  message: string;
  /** Màn hình mở khi bấm "Xem" */
  screen?: 'VitalsTab' | 'RemindersTab' | 'RecordsTab' | 'HomeTab' | 'VaccineSchedule';
  memberId?: string;
  /** Xoá đang chờ người dùng xác nhận */
  pending?: boolean;
  confirmToken?: string;
  /** Trạng thái sau khi người dùng bấm xác nhận hoặc huỷ */
  resolved?: 'confirmed' | 'cancelled';
}

export interface AIChatMessage {
  id?: string;
  role: 'user' | 'model' | 'assistant';
  content: string;
  intent?: string;
  createdAt?: string;
  /** Nguồn dữ liệu / tri thức AI đã dùng (hồ sơ, thuốc đang dùng, sinh hiệu...) */
  sources?: string[];
  memberName?: string;
  isEmergency?: boolean;
  /** Các thao tác AI agent đã thực hiện trong app */
  actions?: AIAgentAction[];
  /** Ảnh người dùng gửi kèm để AI tư vấn (chỉ giữ trong phiên chat hiện tại) */
  imageUri?: string;
}

export interface AIChatResponse {
  answer: string;
  intent?: string;
  disclaimer?: string;
}

// Navigation Param Lists
export type RootStackParamList = {
  Auth: undefined;
  ProfileSetup: undefined;
  Main: undefined;
  VaccineDiseaseDetails: {
    memberId: string;
    memberName: string;
    diseaseName: string;
    canEdit?: boolean;
    initialItems?: VaccineScheduleItem[];
  };
  UserGuide: undefined;
  Reports: undefined;
  VaccineSchedule: undefined;
};

export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
  ForgotPassword: undefined;
};

export type MainTabParamList = {
  HomeTab: undefined;
  VitalsTab: undefined;
  RecordsTab: { focusRecordId?: string } | undefined;
  RemindersTab: { stream?: 'daily' | 'treatment'; selectedDate?: string } | undefined;
  ExpensesTab: undefined;
  AITab: undefined;
  ProfileTab: undefined;
};
