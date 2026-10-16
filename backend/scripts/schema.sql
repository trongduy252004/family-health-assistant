CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. BẢNG NGƯỜI DÙNG (USERS)
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE,
    phone VARCHAR(15) UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    date_of_birth DATE,
    gender VARCHAR(10) CHECK (gender IN ('male', 'female', 'other')),
    blood_type VARCHAR(5),
    height NUMERIC(5,2),
    weight NUMERIC(5,2),
    allergies TEXT,
    underlying_conditions TEXT,
    fcm_token TEXT,
    is_admin BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. BẢNG NHÓM GIA ĐÌNH (FAMILIES)
CREATE TABLE families (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    invite_code VARCHAR(20) UNIQUE NOT NULL,
    created_by UUID REFERENCES users(id) ON DELETE RESTRICT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. BẢNG QUAN HỆ THÀNH VIÊN VÀ PHÂN QUYỀN (FAMILY_MEMBERS)
CREATE TABLE family_members (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    family_id UUID REFERENCES families(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    display_name VARCHAR(100) NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('owner', 'deputy', 'member')),
    is_dependent BOOLEAN DEFAULT FALSE,
    managed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    relationship VARCHAR(50),
    -- Ngày sinh riêng cho thành viên phụ thuộc (trẻ em, người cao tuổi không có tài khoản)
    -- Ưu tiên trường này; fallback sang users.date_of_birth nếu thành viên có tài khoản
    date_of_birth DATE,
    joined_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. BẢNG CHỈ SỐ SINH HIỆU (VITAL_SIGNS)
CREATE TABLE vital_signs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    family_member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
    recorded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    systolic_bp INT,
    diastolic_bp INT,
    blood_glucose NUMERIC(5,2),
    glucose_state VARCHAR(20) CHECK (glucose_state IN ('fasting', 'after_meal', 'random')),
    heart_rate INT,
    height NUMERIC(5,2),
    weight NUMERIC(5,2),
    bmi NUMERIC(4,2),
    warning_level VARCHAR(10) DEFAULT 'normal' CHECK (warning_level IN ('normal', 'warning', 'danger')),
    notes TEXT,
    measured_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 5. BẢNG HỒ SƠ KHÁM CHỮA BỆNH (MEDICAL_RECORDS)
CREATE TABLE medical_records (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    family_member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
    recorded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    medical_facility VARCHAR(255) NOT NULL,
    record_type VARCHAR(20) NOT NULL CHECK (record_type IN ('new_exam', 're_exam', 'vaccination')),
    reason_for_visit TEXT NOT NULL,
    preliminary_diagnosis TEXT,
    doctor_conclusion TEXT,
    document_image_url TEXT,
    examination_date DATE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 6. BẢNG ĐƠN THUỐC VÀ CHI TIẾT THUỐC (PRESCRIPTIONS & MEDICATIONS)
CREATE TABLE prescriptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    medical_record_id UUID NOT NULL REFERENCES medical_records(id) ON DELETE CASCADE,
    prescription_name VARCHAR(150),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE medications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    prescription_id UUID NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
    name VARCHAR(150) NOT NULL,
    dosage VARCHAR(50) NOT NULL,
    frequency VARCHAR(100) NOT NULL,
    timing JSONB NOT NULL,
    instructions VARCHAR(50) CHECK (instructions IN ('before_meal', 'after_meal', 'with_meal')),
    start_date DATE NOT NULL,
    end_date DATE
);

-- 7. BẢNG LỊCH Y TẾ & NHẮC NHỞ (REMINDERS & REMINDER_LOGS)
CREATE TABLE reminders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    family_member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    reminder_type VARCHAR(30) NOT NULL CHECK (reminder_type IN ('medication', 'lab_test', 'appointment', 'vaccination')),
    title VARCHAR(200) NOT NULL,
    notes TEXT,
    frequency_type VARCHAR(20) NOT NULL CHECK (frequency_type IN ('daily', 'weekly', 'monthly', 'custom')),
    reminder_times TIME[] NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE reminder_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    reminder_id UUID NOT NULL REFERENCES reminders(id) ON DELETE CASCADE,
    scheduled_time TIMESTAMP WITH TIME ZONE NOT NULL,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'skipped')),
    action_time TIMESTAMP WITH TIME ZONE
);

-- 8. BẢNG BẢO HIỂM Y TẾ & CHI PHÍ (INSURANCES & MEDICAL_EXPENSES)
CREATE TABLE health_insurances (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    family_member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
    card_number VARCHAR(30) NOT NULL,
    registered_hospital VARCHAR(255) NOT NULL,
    expiry_date DATE NOT NULL,
    card_image_url TEXT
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
    expense_date DATE NOT NULL
);

-- 9. BẢNG LỊCH SỬ HỘI THOẠI AI (AI_CONVERSATIONS)
CREATE TABLE ai_conversations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(10) CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    intent VARCHAR(50),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
-- Nội dung mô tả bệnh dùng chung cho màn hình chi tiết lịch tiêm.
CREATE TABLE IF NOT EXISTS vaccine_disease_info (
    disease_key VARCHAR(160) PRIMARY KEY,
    summary TEXT NOT NULL,
    transmission TEXT NOT NULL,
    concern TEXT NOT NULL,
    causative_agent TEXT,
    recommended_age TEXT,
    vaccine_schedule_detail TEXT,
    source_url TEXT,
    strain_details TEXT,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Danh mục lịch tiêm chuẩn dùng chung. Trạng thái và ngày tiêm thực tế nằm ở vaccine_schedules.
CREATE TABLE IF NOT EXISTS vaccine_schedule_catalog (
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
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_deprecated BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS vaccine_schedule_catalog_diseases (
    template_id UUID NOT NULL REFERENCES vaccine_schedule_catalog(id) ON DELETE CASCADE,
    disease_key VARCHAR(160) NOT NULL REFERENCES vaccine_disease_info(disease_key) ON DELETE CASCADE,
    PRIMARY KEY (template_id, disease_key)
);
