-- Lược đồ CSDL PostgreSQL của Family Health Assistant (lấy từ CSDL đang chạy, khớp backend/src/config/db.ts).
-- 19 bảng thực thể + 1 bảng nối n - n (vaccine_schedule_catalog_diseases).

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(100) UNIQUE,
  phone VARCHAR(15) UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  date_of_birth DATE,
  gender VARCHAR(10),
  blood_type VARCHAR(5),
  height NUMERIC(5,2),
  weight NUMERIC(5,2),
  allergies TEXT,
  underlying_conditions TEXT,
  otp_code VARCHAR(10),
  otp_expires_at TIMESTAMPTZ,
  is_verified BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  emergency_phone VARCHAR(20),
  emergency_contact_name VARCHAR(100),
  is_deleted BOOLEAN DEFAULT false,
  deleted_at TIMESTAMPTZ,
  avatar_url TEXT
);

CREATE TABLE ai_conversations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(10),
  content TEXT NOT NULL,
  intent VARCHAR(50),
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE families (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(100) NOT NULL,
  invite_code VARCHAR(20) NOT NULL UNIQUE,
  created_by UUID REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE family_members (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  family_id UUID REFERENCES families(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  display_name VARCHAR(100) NOT NULL,
  role VARCHAR(50) NOT NULL,
  is_dependent BOOLEAN DEFAULT false,
  managed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  relationship VARCHAR(50),
  date_of_birth DATE,
  joined_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  manager_ids UUID[] DEFAULT '{}',
  vaccine_hidden_diseases TEXT[] NOT NULL DEFAULT '{}'
);

CREATE TABLE medical_records (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  family_member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
  recorded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  medical_facility VARCHAR(255) NOT NULL,
  record_type VARCHAR(100) NOT NULL,
  reason_for_visit TEXT NOT NULL,
  preliminary_diagnosis TEXT,
  doctor_conclusion TEXT,
  document_image_url TEXT,
  examination_date DATE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  department VARCHAR(150),
  doctor_name VARCHAR(150),
  icd_code VARCHAR(20),
  follow_up_date DATE,
  admission_date DATE,
  discharge_date DATE,
  details JSONB
);

CREATE TABLE lab_results (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  medical_record_id UUID NOT NULL REFERENCES medical_records(id) ON DELETE CASCADE,
  test_name VARCHAR(150) NOT NULL,
  result_value VARCHAR(50) NOT NULL,
  unit VARCHAR(30),
  reference_range VARCHAR(80),
  flag VARCHAR(10),
  sort_order INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE medical_expenses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  medical_record_id UUID REFERENCES medical_records(id) ON DELETE SET NULL,
  family_member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
  consultation_fee NUMERIC(12,2) DEFAULT 0,
  lab_test_fee NUMERIC(12,2) DEFAULT 0,
  medicine_fee NUMERIC(12,2) DEFAULT 0,
  insurance_covered NUMERIC(12,2) DEFAULT 0,
  total_amount NUMERIC(12,2) NOT NULL,
  expense_date DATE NOT NULL,
  category VARCHAR(100) DEFAULT 'Khám bệnh',
  notes TEXT,
  receipt_url TEXT,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE prescriptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  medical_record_id UUID NOT NULL REFERENCES medical_records(id) ON DELETE CASCADE,
  prescription_name VARCHAR(150),
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE medications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  prescription_id UUID NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
  name VARCHAR(150) NOT NULL,
  dosage VARCHAR(50) NOT NULL,
  frequency VARCHAR(100) NOT NULL,
  timing JSONB NOT NULL,
  instructions VARCHAR(50),
  total_quantity VARCHAR(100),
  usage_instructions TEXT,
  start_date DATE NOT NULL,
  end_date DATE
);

CREATE TABLE pending_registrations (
  email VARCHAR(100) PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  phone VARCHAR(20),
  password_hash VARCHAR(255) NOT NULL,
  otp_code VARCHAR(10) NOT NULL,
  otp_expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE reminders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  family_member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  reminder_type VARCHAR(100) NOT NULL,
  title VARCHAR(200) NOT NULL,
  notes TEXT,
  frequency_type VARCHAR(20) NOT NULL,
  reminder_times TIME[] NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  start_date DATE,
  end_date DATE,
  custom_days INTEGER[],
  medical_record_id UUID REFERENCES medical_records(id) ON DELETE CASCADE
);

CREATE TABLE reminder_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  reminder_id UUID NOT NULL REFERENCES reminders(id) ON DELETE CASCADE,
  scheduled_time TIMESTAMPTZ NOT NULL,
  status VARCHAR(20) DEFAULT 'pending',
  action_time TIMESTAMPTZ
);

CREATE TABLE treatment_roadmaps (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  family_member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  title VARCHAR(200) NOT NULL,
  diagnosis TEXT,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  cycle_days_on INT DEFAULT 0,
  cycle_days_off INT DEFAULT 0,
  status VARCHAR(20) DEFAULT 'active',
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE treatment_medications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  roadmap_id UUID NOT NULL REFERENCES treatment_roadmaps(id) ON DELETE CASCADE,
  name VARCHAR(150) NOT NULL,
  dosage VARCHAR(50) NOT NULL,
  timing JSONB NOT NULL,
  instructions VARCHAR(50) NOT NULL DEFAULT 'after_meal',
  advance_alert_minutes INT DEFAULT 15,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE treatment_dose_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  roadmap_id UUID NOT NULL REFERENCES treatment_roadmaps(id) ON DELETE CASCADE,
  medication_id UUID REFERENCES treatment_medications(id) ON DELETE SET NULL,
  log_date DATE NOT NULL,
  time_slot VARCHAR(20) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'taken',
  logged_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE vaccine_disease_info (
  disease_key VARCHAR(160) PRIMARY KEY,
  summary TEXT NOT NULL,
  transmission TEXT NOT NULL,
  concern TEXT NOT NULL,
  causative_agent TEXT,
  recommended_age TEXT,
  vaccine_schedule_detail TEXT,
  source_url TEXT,
  strain_details TEXT,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE vaccine_schedule_catalog (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  template_key TEXT NOT NULL UNIQUE,
  plan_key TEXT NOT NULL,
  disease_name VARCHAR(255) NOT NULL,
  disease_keys TEXT[] NOT NULL DEFAULT '{}',
  vaccine_label VARCHAR(200) NOT NULL,
  dose_order INT NOT NULL,
  dose_count INT NOT NULL,
  dose_name VARCHAR(150) NOT NULL,
  target_age_months INT NOT NULL DEFAULT 0,
  target_age_days INT NOT NULL DEFAULT 0,
  target_age_group VARCHAR(120) NOT NULL,
  route VARCHAR(30) NOT NULL DEFAULT 'injection',
  advance_alert_days INT NOT NULL DEFAULT 1,
  recurrence_months INT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_deprecated BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE vaccine_schedule_catalog_diseases (
  template_id UUID REFERENCES vaccine_schedule_catalog(id) ON DELETE CASCADE,
  disease_key VARCHAR(160) REFERENCES vaccine_disease_info(disease_key) ON DELETE CASCADE,
  PRIMARY KEY (template_id, disease_key)
);

CREATE TABLE vaccine_schedules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  family_member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
  vaccine_name VARCHAR(150) NOT NULL,
  disease_prevented VARCHAR(255) NOT NULL,
  dose_order INT NOT NULL DEFAULT 1,
  dose_name VARCHAR(100) NOT NULL,
  target_age_months INT,
  target_age_group VARCHAR(50),
  scheduled_date DATE,
  status VARCHAR(20) DEFAULT 'upcoming',
  administered_date DATE,
  administered_location VARCHAR(200),
  batch_number VARCHAR(50),
  notes TEXT,
  advance_alert_days INT DEFAULT 1,
  recurrence_months INT,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  medical_record_id UUID REFERENCES medical_records(id) ON DELETE SET NULL,
  catalog_template_id UUID REFERENCES vaccine_schedule_catalog(id) ON DELETE SET NULL
);

CREATE TABLE vital_signs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  family_member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
  recorded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  systolic_bp INT,
  diastolic_bp INT,
  blood_glucose NUMERIC(5,2),
  glucose_state VARCHAR(20),
  heart_rate INT,
  temperature NUMERIC(4,1),
  height NUMERIC(5,2),
  weight NUMERIC(5,2),
  bmi NUMERIC(4,2),
  warning_level VARCHAR(10) DEFAULT 'normal',
  notes TEXT,
  measured_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  spo2 INT,
  custom_vital_name VARCHAR(150),
  custom_vital_value VARCHAR(100)
);
