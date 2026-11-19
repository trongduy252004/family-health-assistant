export type UserRole = 'owner' | 'deputy' | 'member';
export type GlucoseState = 'fasting' | 'after_meal' | 'random';
export type WarningLevel = 'normal' | 'warning' | 'danger';
export type RecordType = 'new_exam' | 're_exam' | 'vaccination';
export type ReminderType = 'medication' | 'lab_test' | 'appointment' | 'vaccination';
export type ReminderStatus = 'pending' | 'completed' | 'skipped';

export interface UserProfile {
  id: string;
  fullName: string;
  email?: string;
  phone?: string;
  dateOfBirth?: string;
  gender?: 'male' | 'female' | 'other';
  bloodType?: string;
  height?: number;
  weight?: number;
  allergies?: string;
  underlyingConditions?: string;
}

export interface FamilyMember {
  id: string;
  familyId: string;
  userId?: string;
  displayName: string;
  role: UserRole;
  isDependent: boolean;
  managedBy?: string;
  relationship?: string;
}

export interface VitalSign {
  id: string;
  familyMemberId: string;
  recordedBy: string;
  systolicBp?: number;
  diastolicBp?: number;
  bloodGlucose?: number;
  glucoseState?: GlucoseState;
  heartRate?: number;
  height?: number;
  weight?: number;
  bmi?: number;
  warningLevel: WarningLevel;
  notes?: string;
  measuredAt: string;
}

export interface MedicationItem {
  id?: string;
  name: string;
  dosage: string;
  frequency: string;
  timing: {
    morning: boolean;
    noon: boolean;
    evening: boolean;
  };
  instructions: 'before_meal' | 'after_meal' | 'with_meal';
  /** Tổng số lượng kê trong đơn, VD "14 viên" */
  quantity?: string;
  /** Cách dùng ghi trong đơn, VD "Uống sáng 1 viên, tối 1 viên sau ăn" */
  usage?: string;
  startDate: string;
  endDate?: string;
}

export interface MedicalRecord {
  id: string;
  familyMemberId: string;
  recordedBy: string;
  medicalFacility: string;
  recordType: RecordType;
  reasonForVisit: string;
  preliminaryDiagnosis?: string;
  doctorConclusion?: string;
  documentImageUrl?: string;
  examinationDate: string;
  prescriptions?: MedicationItem[];
}

export interface MedicalExpense {
  id: string;
  familyMemberId: string;
  medicalRecordId?: string;
  consultationFee: number;
  labTestFee: number;
  medicineFee: number;
  insuranceCovered: number;
  totalAmount: number;
  expenseDate: string;
}