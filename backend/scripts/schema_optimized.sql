-- =============================================================================
-- HE THONG CSDL Y TE GIA DINH - BAN SCHEMA TOI UU DUNG LUONG (OPTIMIZED SCHEMA)
-- Du an: Family Health Assistant with AI
-- Muc tieu: Toi uu toi da dung luong luu tru tren Neon Cloud PostgreSQL (Free Tier)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. BANG NGUOI DUNG (USERS)
-- Toi uu: full_name, email, phone co kich thuoc chuan, khong dung TEXT vo han.
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE,
    phone VARCHAR(20) UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    date_of_birth DATE,
    gender VARCHAR(10) CHECK (gender IN ('male', 'female', 'other')),
    blood_type VARCHAR(5),
    height NUMERIC(5,2),
    weight NUMERIC(5,2),
    allergies VARCHAR(255),
    underlying_conditions VARCHAR(255),
    fcm_token VARCHAR(255),
    otp_code VARCHAR(10),
    otp_expires_at TIMESTAMP WITH TIME ZONE,
    is_verified BOOLEAN NOT NULL DEFAULT TRUE,
    is_admin BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. BANG NHOM GIA DINH (FAMILIES)
CREATE TABLE IF NOT EXISTS families (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    invite_code VARCHAR(12) UNIQUE NOT NULL,
    created_by UUID REFERENCES users(id) ON DELETE RESTRICT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. BANG THANH VIEN GIA DINH & PHAN QUYEN (FAMILY_MEMBERS)
CREATE TABLE IF NOT EXISTS family_members (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    display_name VARCHAR(100) NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('owner', 'deputy', 'member')),
    is_dependent BOOLEAN NOT NULL DEFAULT FALSE,
    managed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    relationship VARCHAR(50),
    date_of_birth DATE,
    joined_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. BANG CHI SO SINH HIEU (VITAL_SIGNS) - TOI UU TOI DA DUNG LUONG
-- Toi uu: Dung SMALLINT (2 bytes) cho systolic, diastolic, heart_rate, spo2 thay vi INT (4 bytes)
-- Dung NUMERIC(3,1) cho than nhiet (35.0 - 43.0), VARCHAR(10) cho muc canh bao
CREATE TABLE IF NOT EXISTS vital_signs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    family_member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
    recorded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    systolic_bp SMALLINT,
    diastolic_bp SMALLINT,
    heart_rate SMALLINT,
    blood_glucose NUMERIC(5,2),
    glucose_state VARCHAR(20) CHECK (glucose_state IN ('fasting', 'after_meal', 'random')),
    temperature NUMERIC(3,1),
    spo2 SMALLINT CHECK (spo2 >= 0 AND spo2 <= 100),
    height NUMERIC(5,2),
    weight NUMERIC(5,2),
    bmi NUMERIC(4,2),
    warning_level VARCHAR(10) NOT NULL DEFAULT 'normal' CHECK (warning_level IN ('normal', 'warning', 'danger')),
    notes VARCHAR(255),
    measured_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 5. BANG HO SO BENH AN (MEDICAL_RECORDS)
-- Tuyet doi chi luu URL file/anh, gioi han do dai VARCHAR(500) tranh base64 vao CSDL
CREATE TABLE IF NOT EXISTS medical_records (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    family_member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
    recorded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    medical_facility VARCHAR(200) NOT NULL,
    record_type VARCHAR(50) NOT NULL,
    reason_for_visit VARCHAR(255) NOT NULL,
    preliminary_diagnosis VARCHAR(255),
    doctor_conclusion VARCHAR(500),
    document_image_url VARCHAR(500), -- Chi luu URL/path, KHONG luu base64
    examination_date DATE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 6. BANG DON THUOC & CHI TIET THUOC (PRESCRIPTIONS & MEDICATIONS)
CREATE TABLE IF NOT EXISTS prescriptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    medical_record_id UUID NOT NULL REFERENCES medical_records(id) ON DELETE CASCADE,
    prescription_name VARCHAR(150),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS medications (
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

-- 7. BANG LICH Y TE & NHAC NHO (REMINDERS & REMINDER_LOGS)
CREATE TABLE IF NOT EXISTS reminders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    family_member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    reminder_type VARCHAR(30) NOT NULL,
    title VARCHAR(200) NOT NULL,
    notes VARCHAR(255),
    frequency_type VARCHAR(20) NOT NULL,
    reminder_times TIME[] NOT NULL,
    start_date DATE,
    end_date DATE,
    custom_days INTEGER[],
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS reminder_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    reminder_id UUID NOT NULL REFERENCES reminders(id) ON DELETE CASCADE,
    scheduled_time TIMESTAMP WITH TIME ZONE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'skipped')),
    action_time TIMESTAMP WITH TIME ZONE
);

-- 8. BANG BAO HIEM Y TE & CHI PHI (INSURANCES & MEDICAL_EXPENSES)
CREATE TABLE IF NOT EXISTS health_insurances (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    family_member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
    card_number VARCHAR(30) NOT NULL,
    registered_hospital VARCHAR(200) NOT NULL,
    expiry_date DATE NOT NULL,
    card_image_url VARCHAR(500) -- Chi luu URL/path
);

CREATE TABLE IF NOT EXISTS medical_expenses (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    medical_record_id UUID REFERENCES medical_records(id) ON DELETE SET NULL,
    family_member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
    category VARCHAR(100) NOT NULL DEFAULT 'Khám bệnh',
    consultation_fee NUMERIC(12,2) DEFAULT 0,
    lab_test_fee NUMERIC(12,2) DEFAULT 0,
    medicine_fee NUMERIC(12,2) DEFAULT 0,
    insurance_covered NUMERIC(12,2) DEFAULT 0,
    total_amount NUMERIC(12,2) NOT NULL,
    expense_date DATE NOT NULL,
    notes VARCHAR(255),
    receipt_url VARCHAR(500) -- Chi luu URL/path
);

-- 9. BANG HOI THOAI AI (AI_CONVERSATIONS)
-- Ap dung Retention Policy: gioi han do dai van ban VARCHAR(2000), luu toi da 30 luot/user
CREATE TABLE IF NOT EXISTS ai_conversations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(10) NOT NULL CHECK (role IN ('user', 'assistant')),
    content VARCHAR(2000) NOT NULL,
    intent VARCHAR(50),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 10. BANG THONG TIN TIEM CHUNG DUNG CHUNG (VACCINE_CATALOG)
CREATE TABLE IF NOT EXISTS vaccine_disease_info (
    disease_key VARCHAR(100) PRIMARY KEY,
    summary VARCHAR(500) NOT NULL,
    transmission VARCHAR(255) NOT NULL,
    concern VARCHAR(255) NOT NULL,
    causative_agent VARCHAR(150),
    recommended_age VARCHAR(100),
    vaccine_schedule_detail TEXT,
    source_url VARCHAR(255),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS vaccine_schedule_catalog (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    template_key VARCHAR(100) NOT NULL UNIQUE,
    plan_key VARCHAR(50) NOT NULL,
    disease_name VARCHAR(150) NOT NULL,
    disease_keys TEXT[] NOT NULL DEFAULT '{}',
    vaccine_label VARCHAR(150) NOT NULL,
    dose_order SMALLINT NOT NULL,
    dose_count SMALLINT NOT NULL,
    dose_name VARCHAR(100) NOT NULL,
    target_age_months SMALLINT NOT NULL DEFAULT 0,
    target_age_days SMALLINT NOT NULL DEFAULT 0,
    target_age_group VARCHAR(100) NOT NULL,
    route VARCHAR(30) NOT NULL DEFAULT 'injection',
    advance_alert_days SMALLINT NOT NULL DEFAULT 1,
    recurrence_months SMALLINT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_deprecated BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- =============================================================================
-- RÀ SOÁT & TỐI ƯU HÓA INDEXES (CHỈ GIỮ INDEXES CẦN THIẾT CHO TRUY VẤN)
-- =============================================================================
CREATE INDEX IF NOT EXISTS idx_family_members_fam_user ON family_members (family_id, user_id);
CREATE INDEX IF NOT EXISTS idx_vital_signs_member_date ON vital_signs (family_member_id, measured_at DESC);
CREATE INDEX IF NOT EXISTS idx_medical_records_member_date ON medical_records (family_member_id, examination_date DESC);
CREATE INDEX IF NOT EXISTS idx_reminders_member_active ON reminders (family_member_id) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_reminder_logs_rem_time ON reminder_logs (reminder_id, scheduled_time DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_member_date ON medical_expenses (family_member_id, expense_date DESC);
CREATE INDEX IF NOT EXISTS idx_ai_conversations_user_date ON ai_conversations (user_id, created_at DESC);

-- =============================================================================
-- CHÍNH SÁCH DỌN DẸP DỮ LIỆU ĐỊNH KỲ (DATA PRUNING & RETENTION CLEANUP)
-- =============================================================================
-- 1. Xoa nhat ky nhac nho cu hon 90 ngay
-- DELETE FROM reminder_logs WHERE scheduled_time < NOW() - INTERVAL '90 days';

-- 2. Xoa hoi thoai AI cu hon 30 ngay
-- DELETE FROM ai_conversations WHERE created_at < NOW() - INTERVAL '30 days';

-- 3. Gom don rac va cap nhat thong ke PostgreSQL
-- VACUUM (ANALYZE);
