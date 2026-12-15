import { Pool, types } from 'pg';

// Cột DATE (OID 1082) giữ nguyên dạng 'YYYY-MM-DD'. Mặc định pg đổi thành nửa đêm theo giờ máy chủ:
// máy chạy giờ VN sẽ gửi '2004-02-24T17:00:00Z' cho ngày 25/02 và app hiển thị/lưu lùi 1 ngày.
types.setTypeParser(1082, (value: string) => value);
import dotenv from 'dotenv';
import { vaccineDiseaseInfoSeed } from '../data/vaccineDiseaseInfoSeed';
import { buildVaccineScheduleCatalogSeed } from '../data/vaccineScheduleTemplateSeed';

dotenv.config();

// Không ghi cứng chuỗi kết nối (có mật khẩu) trong code: cấu hình qua biến môi trường DATABASE_URL
// (Railway: DATABASE_URL=${{Postgres.DATABASE_URL}}), hoặc DB_HOST/DB_USER/... cho Postgres chạy trên máy.
const activeDbUrl = process.env.DATABASE_URL || undefined;
if (!activeDbUrl && !process.env.DB_HOST) {
  console.warn('⚠️ Chưa cấu hình DATABASE_URL — đang thử kết nối Postgres local (localhost:5432).');
}

export const pool = activeDbUrl
  ? new Pool({
      connectionString: activeDbUrl,
      ssl: { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 30000,
    })
  : new Pool({
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '5432', 10),
      user: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || 'mysecretpassword',
      database: process.env.DB_NAME || 'family_health_db',
      max: 10,
      idleTimeoutMillis: 30000,
    });

let isPgConnected = false;

const initDbSchema = async () => {
  try {
    await pool.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp";`);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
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
        otp_expires_at TIMESTAMP WITH TIME ZONE,
        is_verified BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      ALTER TABLE users ADD COLUMN IF NOT EXISTS otp_code VARCHAR(10);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS otp_expires_at TIMESTAMP WITH TIME ZONE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT FALSE;
      ALTER TABLE users ALTER COLUMN is_verified SET DEFAULT FALSE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS emergency_phone VARCHAR(20);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS emergency_contact_name VARCHAR(100);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN DEFAULT FALSE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP WITH TIME ZONE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;

      CREATE TABLE IF NOT EXISTS pending_registrations (
        email VARCHAR(100) PRIMARY KEY,
        full_name VARCHAR(100) NOT NULL,
        phone VARCHAR(20),
        password_hash VARCHAR(255) NOT NULL,
        otp_code VARCHAR(10) NOT NULL,
        otp_expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS families (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        name VARCHAR(100) NOT NULL,
        invite_code VARCHAR(20) UNIQUE NOT NULL,
        created_by UUID REFERENCES users(id) ON DELETE RESTRICT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS family_members (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        family_id UUID REFERENCES families(id) ON DELETE CASCADE,
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        display_name VARCHAR(100) NOT NULL,
        role VARCHAR(20) NOT NULL,
        is_dependent BOOLEAN DEFAULT FALSE,
        managed_by UUID REFERENCES users(id) ON DELETE SET NULL,
        relationship VARCHAR(50),
        date_of_birth DATE,
        joined_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      ALTER TABLE family_members ADD COLUMN IF NOT EXISTS date_of_birth DATE;
      ALTER TABLE family_members ADD COLUMN IF NOT EXISTS manager_ids UUID[] DEFAULT '{}';
      ALTER TABLE family_members ADD COLUMN IF NOT EXISTS vaccine_hidden_diseases TEXT[] NOT NULL DEFAULT '{}';

      CREATE TABLE IF NOT EXISTS vital_signs (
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
        measured_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS medical_records (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        family_member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
        recorded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        medical_facility VARCHAR(255) NOT NULL,
        record_type VARCHAR(20) NOT NULL,
        reason_for_visit TEXT NOT NULL,
        preliminary_diagnosis TEXT,
        doctor_conclusion TEXT,
        document_image_url TEXT,
        examination_date DATE NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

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
        instructions VARCHAR(50),
        total_quantity VARCHAR(100),
        usage_instructions TEXT,
        start_date DATE NOT NULL,
        end_date DATE
      );
      -- Đơn thuốc lưu theo 3 trường: tên thuốc, tổng số lượng, cách dùng
      ALTER TABLE medications ADD COLUMN IF NOT EXISTS total_quantity VARCHAR(100);
      ALTER TABLE medications ADD COLUMN IF NOT EXISTS usage_instructions TEXT;

      CREATE TABLE IF NOT EXISTS reminders (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        family_member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
        created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        reminder_type VARCHAR(30) NOT NULL,
        title VARCHAR(200) NOT NULL,
        notes TEXT,
        frequency_type VARCHAR(20) NOT NULL,
        reminder_times TIME[] NOT NULL,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS reminder_logs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        reminder_id UUID NOT NULL REFERENCES reminders(id) ON DELETE CASCADE,
        scheduled_time TIMESTAMP WITH TIME ZONE NOT NULL,
        status VARCHAR(20) DEFAULT 'pending',
        action_time TIMESTAMP WITH TIME ZONE
      );

      CREATE TABLE IF NOT EXISTS medical_expenses (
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

      CREATE TABLE IF NOT EXISTS ai_conversations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role VARCHAR(10),
        content TEXT NOT NULL,
        intent VARCHAR(50),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_ai_conversations_user_time ON ai_conversations(user_id, created_at DESC);
      -- Dữ liệu cũ: câu hỏi & trả lời từng ghi cùng thời điểm → dời câu trả lời thêm 1 ms để sắp xếp đúng thứ tự
      UPDATE ai_conversations a SET created_at = a.created_at + INTERVAL '1 millisecond'
      WHERE a.role <> 'user' AND EXISTS (
        SELECT 1 FROM ai_conversations u
        WHERE u.user_id = a.user_id AND u.role = 'user' AND u.created_at = a.created_at
      );

      ALTER TABLE medical_expenses ADD COLUMN IF NOT EXISTS category VARCHAR(100) DEFAULT 'Khám bệnh';
      ALTER TABLE medical_expenses ADD COLUMN IF NOT EXISTS notes TEXT;
      ALTER TABLE medical_expenses ADD COLUMN IF NOT EXISTS receipt_url TEXT;
      ALTER TABLE medical_expenses ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
      ALTER TABLE vital_signs DROP COLUMN IF EXISTS temp_location;

      ALTER TABLE medical_records ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
      ALTER TABLE medical_records ALTER COLUMN record_type TYPE VARCHAR(100);
      -- Trường bệnh án theo giấy tờ y tế Việt Nam (phiếu khám, xét nghiệm, giấy ra viện, phiếu tiêm)
      ALTER TABLE medical_records ADD COLUMN IF NOT EXISTS department VARCHAR(150);
      ALTER TABLE medical_records ADD COLUMN IF NOT EXISTS doctor_name VARCHAR(150);
      ALTER TABLE medical_records ADD COLUMN IF NOT EXISTS icd_code VARCHAR(20);
      ALTER TABLE medical_records ADD COLUMN IF NOT EXISTS follow_up_date DATE;
      ALTER TABLE medical_records ADD COLUMN IF NOT EXISTS admission_date DATE;
      ALTER TABLE medical_records ADD COLUMN IF NOT EXISTS discharge_date DATE;
      ALTER TABLE medical_records ADD COLUMN IF NOT EXISTS details JSONB;
      CREATE TABLE IF NOT EXISTS lab_results (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        medical_record_id UUID NOT NULL REFERENCES medical_records(id) ON DELETE CASCADE,
        test_name VARCHAR(150) NOT NULL,
        result_value VARCHAR(50) NOT NULL,
        unit VARCHAR(30),
        reference_range VARCHAR(80),
        flag VARCHAR(10),
        sort_order INT DEFAULT 0,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_lab_results_record ON lab_results(medical_record_id);
      ALTER TABLE reminders ALTER COLUMN reminder_type TYPE VARCHAR(100);
      ALTER TABLE reminders ADD COLUMN IF NOT EXISTS start_date DATE;
      ALTER TABLE reminders ADD COLUMN IF NOT EXISTS end_date DATE;
      ALTER TABLE reminders ADD COLUMN IF NOT EXISTS custom_days INTEGER[];
      ALTER TABLE reminders ADD COLUMN IF NOT EXISTS medical_record_id UUID REFERENCES medical_records(id) ON DELETE CASCADE;
      ALTER TABLE reminders DROP CONSTRAINT IF EXISTS reminders_frequency_type_check;
      ALTER TABLE reminders DROP CONSTRAINT IF EXISTS reminders_reminder_type_check;

      -- Bảng Quản lý Lộ trình Đợt điều trị thuốc (Prescription Roadmap)
      CREATE TABLE IF NOT EXISTS treatment_roadmaps (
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
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS treatment_medications (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        roadmap_id UUID NOT NULL REFERENCES treatment_roadmaps(id) ON DELETE CASCADE,
        name VARCHAR(150) NOT NULL,
        dosage VARCHAR(50) NOT NULL,
        timing JSONB NOT NULL,
        instructions VARCHAR(50) NOT NULL DEFAULT 'after_meal',
        advance_alert_minutes INT DEFAULT 15,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS treatment_dose_logs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        roadmap_id UUID NOT NULL REFERENCES treatment_roadmaps(id) ON DELETE CASCADE,
        medication_id UUID REFERENCES treatment_medications(id) ON DELETE SET NULL,
        log_date DATE NOT NULL,
        time_slot VARCHAR(20) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'taken',
        logged_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      -- Bảng Quản lý Lộ trình Tiêm chủng Chuẩn Y Tế (Vaccine Schedule)
      CREATE TABLE IF NOT EXISTS vaccine_schedules (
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
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      ALTER TABLE vaccine_schedules ALTER COLUMN scheduled_date DROP NOT NULL;
      ALTER TABLE vaccine_schedules ADD COLUMN IF NOT EXISTS medical_record_id UUID REFERENCES medical_records(id) ON DELETE SET NULL;

      -- Xóa ngày khuyến nghị cho các bệnh không có độ tuổi tiêm cố định (tiêm theo chỉ định / sau phơi nhiễm như Bệnh dại, Tả, Thương hàn)
      UPDATE vaccine_schedules
      SET scheduled_date = NULL
      WHERE (
        LOWER(disease_prevented) LIKE '%dại%'
        OR LOWER(vaccine_name) LIKE '%dại%'
        OR LOWER(disease_prevented) LIKE '%thương hàn%'
        OR LOWER(vaccine_name) LIKE '%thương hàn%'
        OR LOWER(disease_prevented) LIKE '%bệnh tả%'
        OR LOWER(vaccine_name) LIKE '%tả%'
        OR LOWER(target_age_group) LIKE '%phơi nhiễm%'
        OR LOWER(target_age_group) LIKE '%chỉ định%'
      ) AND (status != 'completed' AND status != 'skipped');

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
      ALTER TABLE vaccine_disease_info ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
      ALTER TABLE vaccine_disease_info ADD COLUMN IF NOT EXISTS causative_agent TEXT;
      ALTER TABLE vaccine_disease_info ADD COLUMN IF NOT EXISTS recommended_age TEXT;
      ALTER TABLE vaccine_disease_info ADD COLUMN IF NOT EXISTS vaccine_schedule_detail TEXT;
      ALTER TABLE vaccine_disease_info ADD COLUMN IF NOT EXISTS source_url TEXT;
      ALTER TABLE vaccine_disease_info ADD COLUMN IF NOT EXISTS strain_details TEXT;

      -- Lịch chuẩn dùng chung; không lưu trạng thái tiêm của từng trẻ trong bảng này.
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
      ALTER TABLE vaccine_schedule_catalog ADD COLUMN IF NOT EXISTS is_deprecated BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE vaccine_schedule_catalog DROP CONSTRAINT IF EXISTS vaccine_schedule_catalog_plan_key_dose_order_target_age_gro_key;
      CREATE TABLE IF NOT EXISTS vaccine_schedule_catalog_diseases (
        template_id UUID NOT NULL REFERENCES vaccine_schedule_catalog(id) ON DELETE CASCADE,
        disease_key VARCHAR(160) NOT NULL REFERENCES vaccine_disease_info(disease_key) ON DELETE CASCADE,
        PRIMARY KEY (template_id, disease_key)
      );
      ALTER TABLE vaccine_schedules ADD COLUMN IF NOT EXISTS catalog_template_id UUID REFERENCES vaccine_schedule_catalog(id) ON DELETE SET NULL;

      ALTER TABLE vaccine_schedules ADD COLUMN IF NOT EXISTS recurrence_months INT;
      -- Chuẩn hóa tên lịch cũ thành loại bệnh; giữ nguyên hồ sơ tiêm tùy chỉnh.
      UPDATE vaccine_schedules SET vaccine_name = disease_prevented
      WHERE target_age_group IS DISTINCT FROM 'Tùy chỉnh' AND vaccine_name IS DISTINCT FROM disease_prevented;

      ALTER TABLE vital_signs ADD COLUMN IF NOT EXISTS spo2 INT;
      ALTER TABLE vital_signs ADD COLUMN IF NOT EXISTS custom_vital_name VARCHAR(150);
      ALTER TABLE vital_signs ADD COLUMN IF NOT EXISTS custom_vital_value VARCHAR(100);
      ALTER TABLE family_members ALTER COLUMN role TYPE VARCHAR(50);
      ALTER TABLE family_members ALTER COLUMN relationship TYPE VARCHAR(50);
      -- Chuẩn hóa tên vai trò hiển thị; giữ role kỹ thuật owner/deputy/member không đổi.
      UPDATE family_members
      SET relationship = regexp_replace(
        regexp_replace(relationship, 'Chủ hộ', 'Trưởng nhóm', 'gi'),
        'Phó chủ hộ|Phó chủ', 'Phó nhóm', 'gi'
      )
      WHERE relationship ILIKE '%Chủ hộ%'
         OR relationship ILIKE '%Phó chủ hộ%'
         OR relationship ILIKE '%Phó chủ%';

      -- Cho phép family_id = NULL khi người dùng chưa tham gia nhóm hoặc rời nhóm để bảo toàn 100% dữ liệu cá nhân
      ALTER TABLE family_members ALTER COLUMN family_id DROP NOT NULL;

      CREATE UNIQUE INDEX IF NOT EXISTS uq_family_members_family_user
        ON family_members (family_id, user_id);
      CREATE UNIQUE INDEX IF NOT EXISTS uq_reminder_logs_occurrence
        ON reminder_logs (reminder_id, scheduled_time);
      CREATE UNIQUE INDEX IF NOT EXISTS uq_treatment_dose_logs_occurrence
        ON treatment_dose_logs (roadmap_id, medication_id, log_date, time_slot) NULLS NOT DISTINCT;

      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_users_date_of_birth') THEN
          ALTER TABLE users ADD CONSTRAINT chk_users_date_of_birth
            CHECK (date_of_birth IS NULL OR date_of_birth >= DATE '1900-01-01');
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_family_members_date_of_birth') THEN
          ALTER TABLE family_members ADD CONSTRAINT chk_family_members_date_of_birth
            CHECK (date_of_birth IS NULL OR date_of_birth >= DATE '1900-01-01');
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_vital_sign_ranges') THEN
          ALTER TABLE vital_signs ADD CONSTRAINT chk_vital_sign_ranges CHECK (
            (systolic_bp IS NULL OR systolic_bp BETWEEN 40 AND 300) AND
            (diastolic_bp IS NULL OR diastolic_bp BETWEEN 20 AND 200) AND
            (heart_rate IS NULL OR heart_rate BETWEEN 20 AND 300) AND
            (temperature IS NULL OR temperature BETWEEN 25 AND 45) AND
            (spo2 IS NULL OR spo2 BETWEEN 0 AND 100) AND
            (height IS NULL OR height BETWEEN 30 AND 300) AND
            (weight IS NULL OR weight BETWEEN 0.5 AND 500) AND
            (bmi IS NULL OR bmi BETWEEN 5 AND 100) AND
            warning_level IN ('normal', 'warning', 'danger')
          );
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_medications_date_range') THEN
          ALTER TABLE medications ADD CONSTRAINT chk_medications_date_range
            CHECK (end_date IS NULL OR end_date >= start_date);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_reminders_schedule') THEN
          ALTER TABLE reminders ADD CONSTRAINT chk_reminders_schedule CHECK (
            reminder_type IN ('medication', 'lab_test', 'appointment', 'checkup', 'vital_check', 'vaccination', 'buy_medicine', 'other') AND
            frequency_type IN ('none', 'daily', 'weekly', 'monthly', 'custom') AND
            cardinality(reminder_times) > 0 AND
            (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
          );
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_reminder_logs_status') THEN
          ALTER TABLE reminder_logs ADD CONSTRAINT chk_reminder_logs_status
            CHECK (status IN ('pending', 'completed', 'skipped'));
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_treatment_roadmaps') THEN
          ALTER TABLE treatment_roadmaps ADD CONSTRAINT chk_treatment_roadmaps CHECK (
            end_date >= start_date AND cycle_days_on >= 0 AND cycle_days_off >= 0 AND
            status IN ('active', 'completed', 'paused', 'cancelled')
          );
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_treatment_dose_logs_status') THEN
          ALTER TABLE treatment_dose_logs ADD CONSTRAINT chk_treatment_dose_logs_status
            CHECK (status IN ('taken', 'skipped'));
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_medical_expenses_amounts') THEN
          ALTER TABLE medical_expenses ADD CONSTRAINT chk_medical_expenses_amounts
            CHECK (consultation_fee >= 0 AND lab_test_fee >= 0 AND medicine_fee >= 0 AND insurance_covered >= 0 AND total_amount >= 0);
        END IF;
        ALTER TABLE vaccine_schedules DROP CONSTRAINT IF EXISTS chk_vaccine_schedules;
        ALTER TABLE vaccine_schedules ADD CONSTRAINT chk_vaccine_schedules CHECK (
          dose_order >= 1 AND
          (target_age_months IS NULL OR target_age_months >= 0) AND
          advance_alert_days >= 0 AND
          (recurrence_months IS NULL OR recurrence_months >= 0) AND
          status IN ('upcoming', 'overdue', 'scheduled', 'completed', 'booster', 'skipped')
        );
      END $$;
      CREATE INDEX IF NOT EXISTS idx_vaccine_schedules_member ON vaccine_schedules(family_member_id);
      CREATE INDEX IF NOT EXISTS idx_vaccine_schedules_status ON vaccine_schedules(status);
      CREATE INDEX IF NOT EXISTS idx_family_members_family ON family_members(family_id);
      CREATE INDEX IF NOT EXISTS idx_family_members_user ON family_members(user_id);
      CREATE INDEX IF NOT EXISTS idx_family_members_managed ON family_members(managed_by);
      DELETE FROM users WHERE email = 'admin@familyhealth.vn';    `);
    for (const [diseaseKey, info] of Object.entries(vaccineDiseaseInfoSeed)) {
      await pool.query(
        `INSERT INTO vaccine_disease_info
         (disease_key, summary, transmission, concern, causative_agent, recommended_age, vaccine_schedule_detail, source_url, strain_details)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (disease_key) DO UPDATE SET
           causative_agent = COALESCE(vaccine_disease_info.causative_agent, EXCLUDED.causative_agent),
           recommended_age = COALESCE(vaccine_disease_info.recommended_age, EXCLUDED.recommended_age),
           vaccine_schedule_detail = COALESCE(vaccine_disease_info.vaccine_schedule_detail, EXCLUDED.vaccine_schedule_detail),
           source_url = COALESCE(vaccine_disease_info.source_url, EXCLUDED.source_url),
           strain_details = COALESCE(vaccine_disease_info.strain_details, EXCLUDED.strain_details)`,
        [diseaseKey, info.summary, info.transmission, info.concern, info.causative_agent, info.recommended_age, info.vaccine_schedule_detail, info.source_url, info.strain_details || null]
      );
    }
    const catalogSeed = buildVaccineScheduleCatalogSeed();
    for (const template of catalogSeed) {
      const route = /uống/i.test(template.name) || /uống/i.test(template.doseName) ? 'oral' : 'injection';
      await pool.query(
        `INSERT INTO vaccine_schedule_catalog
         (template_key, plan_key, disease_name, disease_keys, vaccine_label, dose_order, dose_count, dose_name,
          target_age_months, target_age_days, target_age_group, route, advance_alert_days, recurrence_months, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
         ON CONFLICT (template_key) DO NOTHING`,
        [template.templateKey, template.planKey, template.disease, template.diseaseKeys, template.disease,
          template.doseOrder, template.doseCount, template.doseName, template.ageMonths, template.ageDays || 0,
          template.ageGroup, route, template.advanceAlertDays, template.recurrenceMonths || null, template.isActive !== false]
      );
      const catalogId = await pool.query('SELECT id FROM vaccine_schedule_catalog WHERE template_key = $1', [template.templateKey]);
      for (const diseaseKey of template.diseaseKeys) {
        await pool.query(
          'INSERT INTO vaccine_schedule_catalog_diseases (template_id, disease_key) VALUES ($1, $2) ON CONFLICT DO NOTHING',
          [catalogId.rows[0].id, diseaseKey]
        );
      }
    }
    await pool.query(
      `UPDATE vaccine_schedule_catalog SET is_active = FALSE, is_deprecated = TRUE, updated_at = CURRENT_TIMESTAMP
       WHERE template_key = ANY($1::text[]) AND NOT (template_key = ANY($2::text[]))`,
      [catalogSeed.map((template) => template.legacyTemplateKey), catalogSeed.map((template) => template.templateKey)]
    );
    // Gắn các lịch cũ vào danh mục khi khớp chính xác; không sửa trạng thái/ngày tiêm.
    await pool.query(
      `WITH unique_matches AS (
         SELECT s.id AS schedule_id, MIN(c.id::text)::uuid AS template_id
         FROM vaccine_schedules s
         JOIN vaccine_schedule_catalog c
           ON s.disease_prevented = c.disease_name
          AND s.dose_order = c.dose_order
          AND s.target_age_months IS NOT DISTINCT FROM c.target_age_months
         AND s.target_age_group = c.target_age_group
          AND c.is_deprecated = FALSE
         WHERE s.catalog_template_id IS NULL
         GROUP BY s.id HAVING COUNT(*) = 1
       )
       UPDATE vaccine_schedules s SET catalog_template_id = m.template_id
       FROM unique_matches m WHERE s.id = m.schedule_id`
    );
    console.log('✅ [PostgreSQL Schema]: Khởi tạo các bảng cơ sở dữ liệu PostgreSQL thành công.');
  } catch (err) {
    console.warn('Lỗi khởi tạo schema PostgreSQL:', (err as Error).message);
  }
};

let reconnectTimeout: NodeJS.Timeout | null = null;

export const connectWithRetry = () => {
  pool.connect((err, _client, done) => {
    if (err) {
      const pgError = err as NodeJS.ErrnoException;
      isPgConnected = false;
      console.error(
        `❌ [PostgreSQL ERROR]: Không thể kết nối tới Cloud PostgreSQL Database (mã: ${pgError.code || 'không rõ'}, lý do: ${pgError.message}).`,
      );
      console.error('🔄 Đang tự động kết nối lại Cloud Database sau 5 giây...');
      if (done) done();
      if (!reconnectTimeout) {
        reconnectTimeout = setTimeout(() => {
          reconnectTimeout = null;
          connectWithRetry();
        }, 5000);
      }
    } else {
      isPgConnected = true;
      if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
        reconnectTimeout = null;
      }
      console.log('✅ [PostgreSQL]: ĐÃ KẾT NỐI THÀNH CÔNG VỚI CLOUD POSTGRESQL DATABASE (Railway).');
      console.log('Mọi dữ liệu sẽ được lưu trữ trên Cloud!');
      if (done) done();
      initDbSchema();
    }
  });
};

connectWithRetry();

export const isDatabaseConnected = (): boolean => isPgConnected;
