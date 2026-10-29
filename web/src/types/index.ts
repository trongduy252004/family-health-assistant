export type Role = 'OWNER' | 'CAREGIVER' | 'MEMBER' | 'ADMIN';

export type Relationship = 'Ông' | 'Bà' | 'Bố' | 'Mẹ' | 'Con' | 'Cháu' | 'Chắt' | 'Bản thân' | 'Khác';

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: Role;
  relationship?: Relationship;
  family_id?: string;
  avatar_url?: string;
  blood_type?: string;
  allergies?: string;
  underlying_conditions?: string;
  date_of_birth?: string;
  gender?: string;
  is_verified?: boolean;
  is_admin?: boolean;
}

export interface FamilyMember {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  role: Role;
  relationship: Relationship;
  avatar_url?: string;
  blood_type?: string;
  allergies?: string;
  underlying_conditions?: string;
  date_of_birth?: string;
  gender?: string;
  generation?: number; // 1: Cụ/Ông Bà, 2: Bố Mẹ, 3: Con Cháu
}

export interface Family {
  id: string;
  name: string;
  family_code: string;
  owner_id?: string;
  created_at?: string;
  members: FamilyMember[];
}

export interface VitalSign {
  id: string;
  user_id: string;
  blood_pressure_systolic?: number;
  blood_pressure_diastolic?: number;
  heart_rate?: number;
  blood_sugar?: number;
  sugar_status?: 'fasting' | 'postprandial' | 'random';
  spo2?: number;
  temperature?: number;
  weight?: number;
  height?: number;
  bmi?: number;
  notes?: string;
  recorded_at: string;
}

export interface PrescriptionItem {
  name: string;
  dosage: string;
  frequency: string;
  timing?: string; // Sáng, Trưa, Chiều, Tối
  duration?: string;
  notes?: string;
}

export interface MedicalRecord {
  id: string;
  user_id: string;
  record_type: 'KhamBenh' | 'XetNghiem' | 'DonThuoc' | 'TiemChung' | 'ChuanDoanHinhAnh' | 'Khac';
  title: string;
  hospital_name?: string;
  doctor_name?: string;
  diagnosis?: string;
  symptoms?: string;
  prescription_details?: PrescriptionItem[] | string;
  notes?: string;
  file_urls?: string[];
  exam_date: string;
  created_at: string;
}

export interface Reminder {
  id: string;
  user_id: string;
  title: string;
  reminder_type: 'medication' | 'appointment' | 'vaccine' | 'vitals_check' | 'other' | string;
  reminder_time: string; // HH:mm
  reminder_times?: string[];
  frequency_type?: string;
  days_of_week?: string[];
  dosage?: string;
  notes?: string;
  status: 'PENDING' | 'TAKEN' | 'SKIPPED';
  is_active: boolean;
  start_date?: string;
  end_date?: string;
  recent_logs?: Array<{
    id?: string;
    reminder_id?: string;
    scheduled_time?: string;
    status: 'completed' | 'skipped' | string;
    action_time?: string;
  }>;
}

export interface Expense {
  id: string;
  user_id: string;
  title: string;
  expense_type: 'kham_benh' | 'thuoc' | 'xet_nghiem' | 'dieu_tri' | 'khac';
  total_amount: number;
  insurance_paid: number;
  user_paid: number;
  expense_date: string;
  receipt_url?: string;
  notes?: string;
}

export interface Insurance {
  id: string;
  user_id: string;
  card_number: string;
  full_name: string;
  hospital_code?: string;
  hospital_name?: string;
  valid_from?: string;
  valid_to?: string;
  card_front_url?: string;
  card_back_url?: string;
}

export interface Vaccine {
  id: string;
  vaccine_name: string;
  disease_prevented: string;
  dose_order: number;
  dose_name: string;
  target_age_months?: number;
  target_age_group?: string;
  scheduled_date: string;
  administered_date?: string;
  administered_location?: string;
  batch_number?: string;
  status: 'completed' | 'upcoming' | 'overdue' | 'scheduled' | 'booster';
  notes?: string;
}

export interface TreatmentRoadmap {
  id: string;
  user_id: string;
  title: string;
  diagnosis: string;
  doctor_in_charge?: string;
  start_date: string;
  expected_end_date?: string;
  status: 'IN_PROGRESS' | 'COMPLETED' | 'PAUSED';
  stages: {
    stage_number: number;
    title: string;
    description: string;
    status: 'COMPLETED' | 'IN_PROGRESS' | 'PENDING';
    target_date?: string;
  }[];
}
