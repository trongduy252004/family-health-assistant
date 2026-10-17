import { Pool } from 'pg';
import dotenv from 'dotenv';
import crypto from 'crypto';
import { vaccineDiseaseInfoSeed } from '../data/vaccineDiseaseInfoSeed';
import { buildVaccineScheduleCatalogSeed } from '../data/vaccineScheduleTemplateSeed';

dotenv.config();

export const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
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
        fcm_token TEXT,
        otp_code VARCHAR(10),
        otp_expires_at TIMESTAMP WITH TIME ZONE,
        is_verified BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      ALTER TABLE users ADD COLUMN IF NOT EXISTS otp_code VARCHAR(10);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS otp_expires_at TIMESTAMP WITH TIME ZONE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT TRUE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN DEFAULT FALSE;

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
        temp_location VARCHAR(50),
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
        start_date DATE NOT NULL,
        end_date DATE
      );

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

      CREATE TABLE IF NOT EXISTS health_insurances (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        family_member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
        card_number VARCHAR(30) NOT NULL,
        registered_hospital VARCHAR(255) NOT NULL,
        expiry_date DATE NOT NULL,
        card_image_url TEXT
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

      ALTER TABLE medical_expenses ADD COLUMN IF NOT EXISTS category VARCHAR(100) DEFAULT 'Khám bệnh';
      ALTER TABLE medical_expenses ADD COLUMN IF NOT EXISTS notes TEXT;
      ALTER TABLE medical_expenses ADD COLUMN IF NOT EXISTS receipt_url TEXT;

      ALTER TABLE medical_records ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
      ALTER TABLE medical_records ALTER COLUMN record_type TYPE VARCHAR(100);
      ALTER TABLE reminders ALTER COLUMN reminder_type TYPE VARCHAR(100);
      ALTER TABLE reminders ADD COLUMN IF NOT EXISTS start_date DATE;
      ALTER TABLE reminders ADD COLUMN IF NOT EXISTS end_date DATE;
      ALTER TABLE reminders ADD COLUMN IF NOT EXISTS custom_days INTEGER[];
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
        scheduled_date DATE NOT NULL,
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
      ALTER TABLE family_members ALTER COLUMN role TYPE VARCHAR(50);
      ALTER TABLE family_members ALTER COLUMN relationship TYPE VARCHAR(50);
    `);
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

pool.connect((err, client, done) => {
  if (err) {
    const pgError = err as NodeJS.ErrnoException;
    console.warn(
      `⚠️ [PostgreSQL]: Không kết nối được DB (mã: ${pgError.code || 'không rõ'}, lý do: ${pgError.message}). Hệ thống chuyển sang kho dữ liệu In-Memory Fallback.`,
    );
    isPgConnected = false;
  } else {
    console.log('✅ [PostgreSQL]: Đã kết nối thành công với PostgreSQL Database.');
    isPgConnected = true;
    if (done) done();
    initDbSchema();
  }
});

// Kho lưu trữ In-Memory Fallback với dữ liệu mẫu hoàn chỉnh 3 thế hệ (6 thành viên)
const DEFAULT_DAD_ID = 'user-dad-001';
const DEFAULT_FAMILY_ID = 'fam-3gen-001';

const inMemoryStore = {
  users: [
    {
      id: DEFAULT_DAD_ID,
      full_name: 'Nguyễn Văn Cường',
      email: 'bo.cuong@familyhealth.vn',
      phone: '0912345678',
      password_hash: '$2b$10$xB.2VUDD6miKd/R1Tx5aHOUvoZoZgg3iy5rwL4wjqSrD3WqJs4aES', // 123456
      date_of_birth: '1981-05-10',
      gender: 'male',
      blood_type: 'O+',
      height: 172,
      weight: 68,
      allergies: 'Không có',
      underlying_conditions: 'Sức khỏe tốt',
      is_verified: true,
      created_at: new Date().toISOString(),
    },
    {
      id: 'user-demo-001',
      full_name: 'Trần Văn Bố',
      email: 'demo@familyhealth.vn',
      phone: '0901234567',
      password_hash: '$2b$10$xB.2VUDD6miKd/R1Tx5aHOUvoZoZgg3iy5rwL4wjqSrD3WqJs4aES', // 123456
      date_of_birth: '1982-05-15',
      gender: 'male',
      blood_type: 'O+',
      height: 172,
      weight: 68,
      allergies: 'Dị ứng phấn hoa nhẹ',
      underlying_conditions: 'Sức khỏe tốt',
      is_verified: true,
      created_at: new Date().toISOString(),
    },
    {
      id: 'user-mom-001',
      full_name: 'Lê Thị Dung',
      email: 'me.dung@familyhealth.vn',
      phone: '0912345679',
      password_hash: '$2b$10$xB.2VUDD6miKd/R1Tx5aHOUvoZoZgg3iy5rwL4wjqSrD3WqJs4aES', // 123456
      date_of_birth: '1984-08-20',
      gender: 'female',
      blood_type: 'A+',
      height: 160,
      weight: 52,
      allergies: 'Không có',
      underlying_conditions: 'Khỏe mạnh',
      is_verified: true,
      created_at: new Date().toISOString(),
    },
    {
      id: 'user-duy-001',
      full_name: 'Đào Trọng Duy',
      email: 'trongduysv7@gmail.com',
      phone: '0987654321',
      password_hash: '$2b$10$QXV1YBuTA6DPiNOcyX4qlukOVqR2wvyZYDFq/2HqA33M3PU3q.UGq', // Password123!
      date_of_birth: '2004-02-25',
      gender: 'male',
      blood_type: 'O+',
      height: 175,
      weight: 65,
      allergies: 'Không có',
      underlying_conditions: 'Khỏe mạnh',
      is_verified: true,
      created_at: new Date().toISOString(),
    },
  ] as any[],
  families: [
    {
      id: DEFAULT_FAMILY_ID,
      name: 'Gia đình 3 Thế Hệ Hạnh Phúc',
      invite_code: 'FH8888',
      created_by: DEFAULT_DAD_ID,
      created_at: new Date().toISOString(),
    },
  ] as any[],
  familyMembers: [
    {
      id: 'mem-dad',
      family_id: DEFAULT_FAMILY_ID,
      user_id: DEFAULT_DAD_ID,
      display_name: 'Bố (Chủ hộ - 42 tuổi)',
      role: 'owner',
      is_dependent: false,
      managed_by: null,
      relationship: 'Bố',
      joined_at: new Date().toISOString(),
    },
    {
      id: 'mem-grandpa',
      family_id: DEFAULT_FAMILY_ID,
      user_id: null,
      display_name: 'Ông Nội (Trần Văn Cụ - 75 tuổi)',
      role: 'member',
      is_dependent: true,
      managed_by: DEFAULT_DAD_ID,
      relationship: 'Ông Nội',
      joined_at: new Date().toISOString(),
    },
    {
      id: 'mem-grandma',
      family_id: DEFAULT_FAMILY_ID,
      user_id: null,
      display_name: 'Bà Nội (Nguyễn Thị Cụ - 72 tuổi)',
      role: 'member',
      is_dependent: true,
      managed_by: DEFAULT_DAD_ID,
      relationship: 'Bà Nội',
      joined_at: new Date().toISOString(),
    },
    {
      id: 'mem-mom',
      family_id: DEFAULT_FAMILY_ID,
      user_id: null,
      display_name: 'Mẹ (Lê Thị Mẹ - 40 tuổi)',
      role: 'deputy',
      is_dependent: false,
      managed_by: DEFAULT_DAD_ID,
      relationship: 'Mẹ / Vợ',
      joined_at: new Date().toISOString(),
    },
    {
      id: 'mem-son',
      family_id: DEFAULT_FAMILY_ID,
      user_id: null,
      display_name: 'Con Trai (Trần Văn Con - 16 tuổi)',
      role: 'member',
      is_dependent: true,
      managed_by: DEFAULT_DAD_ID,
      relationship: 'Con Trai',
      joined_at: new Date().toISOString(),
    },
    {
      id: 'mem-daughter',
      family_id: DEFAULT_FAMILY_ID,
      user_id: null,
      display_name: 'Con Gái Út (Trần Thị Út - 8 tuổi)',
      role: 'member',
      is_dependent: true,
      managed_by: DEFAULT_DAD_ID,
      relationship: 'Con Gái',
      joined_at: new Date().toISOString(),
    },
  ] as any[],
  vitalSigns: [
    // Sinh hiệu Ông Nội (Cao huyết áp độ 2)
    {
      id: 'vit-grandpa-1',
      family_member_id: 'mem-grandpa',
      recorded_by: DEFAULT_DAD_ID,
      systolic_bp: 165,
      diastolic_bp: 102,
      blood_glucose: 5.6,
      glucose_state: 'fasting',
      heart_rate: 88,
      temperature: 37.0,
      height: 165,
      weight: 60,
      bmi: 22.04,
      warning_level: 'warning',
      notes: 'Huyết áp cao buổi sáng, hơi chóng mặt',
      measured_at: new Date(Date.now() - 3600000).toISOString(),
    },
    // Sinh hiệu Bà Nội (Đái tháo đường type 2)
    {
      id: 'vit-grandma-1',
      family_member_id: 'mem-grandma',
      recorded_by: DEFAULT_DAD_ID,
      systolic_bp: 135,
      diastolic_bp: 85,
      blood_glucose: 8.2,
      glucose_state: 'postprandial',
      heart_rate: 76,
      temperature: 36.6,
      height: 155,
      weight: 56,
      bmi: 23.31,
      warning_level: 'warning',
      notes: 'Đường huyết sau ăn 2 giờ tăng nhẹ',
      measured_at: new Date(Date.now() - 7200000).toISOString(),
    },
    // Sinh hiệu Bố
    {
      id: 'vit-dad-1',
      family_member_id: 'mem-dad',
      recorded_by: DEFAULT_DAD_ID,
      systolic_bp: 118,
      diastolic_bp: 78,
      blood_glucose: 5.2,
      glucose_state: 'fasting',
      heart_rate: 72,
      temperature: 36.8,
      height: 172,
      weight: 68,
      bmi: 22.99,
      warning_level: 'normal',
      notes: 'Sức khỏe ổn định',
      measured_at: new Date(Date.now() - 86400000).toISOString(),
    },
    // Sinh hiệu Mẹ
    {
      id: 'vit-mom-1',
      family_member_id: 'mem-mom',
      recorded_by: DEFAULT_DAD_ID,
      systolic_bp: 115,
      diastolic_bp: 75,
      blood_glucose: 5.0,
      glucose_state: 'fasting',
      heart_rate: 70,
      temperature: 36.5,
      height: 160,
      weight: 52,
      bmi: 20.31,
      warning_level: 'normal',
      notes: 'Chỉ số bình thường',
      measured_at: new Date(Date.now() - 86400000).toISOString(),
    },
    // Sinh hiệu Con trai
    {
      id: 'vit-son-1',
      family_member_id: 'mem-son',
      recorded_by: DEFAULT_DAD_ID,
      systolic_bp: 110,
      diastolic_bp: 70,
      blood_glucose: 4.9,
      glucose_state: 'random',
      heart_rate: 78,
      temperature: 36.7,
      height: 175,
      weight: 62,
      bmi: 20.24,
      warning_level: 'normal',
      notes: 'Phát triển thể lực tốt',
      measured_at: new Date(Date.now() - 86400000).toISOString(),
    },
    // Sinh hiệu Con gái út
    {
      id: 'vit-daughter-1',
      family_member_id: 'mem-daughter',
      recorded_by: DEFAULT_DAD_ID,
      systolic_bp: 100,
      diastolic_bp: 65,
      blood_glucose: null,
      glucose_state: null,
      heart_rate: 85,
      temperature: 37.8,
      height: 125,
      weight: 26,
      bmi: 16.64,
      warning_level: 'warning',
      notes: 'Bé hơi sốt nhẹ do viêm họng',
      measured_at: new Date(Date.now() - 1800000).toISOString(),
    },
  ] as any[],
  medicalRecords: [
    {
      id: 'rec-grandpa-1',
      family_member_id: 'mem-grandpa',
      recorded_by: DEFAULT_DAD_ID,
      medical_facility: 'Bệnh viện Tim Tâm Đức',
      record_type: 'Khám chuyên khoa Tim Mạch',
      reason_for_visit: 'Tức ngực, huyết áp dao động thất thường',
      preliminary_diagnosis: 'Tăng huyết áp vô căn độ 2 - Nguy cơ tim mạch vừa',
      doctor_conclusion: 'Kiểm soát huyết áp mục tiêu < 130/80 mmHg, hạn chế ăn mặn',
      document_image_url: 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=800',
      examination_date: '2026-09-25T08:30:00.000Z',
      created_at: new Date().toISOString(),
    },
    {
      id: 'rec-grandma-1',
      family_member_id: 'mem-grandma',
      recorded_by: DEFAULT_DAD_ID,
      medical_facility: 'Bệnh viện Chợ Rẫy TP.HCM',
      record_type: 'Khám Nội tiết & Chuyển hóa',
      reason_for_visit: 'Tái khám định kỳ Đái tháo đường',
      preliminary_diagnosis: 'Đái tháo đường Type 2 - HbA1c 7.1%',
      doctor_conclusion: 'Duy trì chế độ ăn kiểm soát carbohydrate, vận động nhẹ nhàng',
      document_image_url: null,
      examination_date: '2026-09-20T09:15:00.000Z',
      created_at: new Date().toISOString(),
    },
    {
      id: 'rec-daughter-1',
      family_member_id: 'mem-daughter',
      recorded_by: DEFAULT_DAD_ID,
      medical_facility: 'Bệnh viện Nhi Đồng 1',
      record_type: 'Khám Nhi khoa tổng quát',
      reason_for_visit: 'Sốt, ho có đờm, đau họng',
      preliminary_diagnosis: 'Viêm mũi họng cấp tính do virus',
      doctor_conclusion: 'Cho uống nhiều nước, nghỉ ngơi, theo dõi nhiệt độ',
      document_image_url: null,
      examination_date: '2026-10-01T14:00:00.000Z',
      created_at: new Date().toISOString(),
    },
  ] as any[],
  prescriptions: [
    {
      id: 'pres-grandpa-1',
      medical_record_id: 'rec-grandpa-1',
      prescription_name: 'Đơn thuốc Điều trị Tăng huyết áp',
      created_at: new Date().toISOString(),
    },
    {
      id: 'pres-grandma-1',
      medical_record_id: 'rec-grandma-1',
      prescription_name: 'Đơn thuốc Kiểm soát Đường huyết',
      created_at: new Date().toISOString(),
    },
  ] as any[],
  medications: [
    {
      id: 'med-1',
      prescription_id: 'pres-grandpa-1',
      name: 'Amlodipine',
      dosage: '5mg',
      frequency: '1 viên / ngày (Sáng sau ăn)',
      timing: ['08:00'],
      instructions: 'Uống đều đặn mỗi sáng',
      start_date: '2026-09-25',
      end_date: '2026-10-25',
    },
    {
      id: 'med-2',
      prescription_id: 'pres-grandpa-1',
      name: 'Losartan',
      dosage: '50mg',
      frequency: '1 viên / ngày (Sáng)',
      timing: ['08:00'],
      instructions: 'Uống cùng lúc Amlodipine',
      start_date: '2026-09-25',
      end_date: '2026-10-25',
    },
    {
      id: 'med-3',
      prescription_id: 'pres-grandma-1',
      name: 'Metformin',
      dosage: '500mg',
      frequency: '2 viên / ngày (Sau ăn sáng, tối)',
      timing: ['07:30', '19:00'],
      instructions: 'Uống ngay sau bữa ăn chính',
      start_date: '2026-09-20',
      end_date: '2026-10-20',
    },
  ] as any[],
  reminders: [
    {
      id: 'rem-1',
      family_member_id: 'mem-grandpa',
      created_by: DEFAULT_DAD_ID,
      reminder_type: 'medication',
      title: 'Uống thuốc Amlodipine 5mg & Losartan 50mg',
      notes: 'Uống sau bữa ăn sáng 15 phút',
      frequency_type: 'daily',
      reminder_times: ['08:00'],
      is_active: true,
      created_at: new Date().toISOString(),
    },
    {
      id: 'rem-2',
      family_member_id: 'mem-grandma',
      created_by: DEFAULT_DAD_ID,
      reminder_type: 'medication',
      title: 'Uống Metformin 500mg',
      notes: 'Uống ngay sau bữa tối',
      frequency_type: 'daily',
      reminder_times: ['19:00'],
      is_active: true,
      created_at: new Date().toISOString(),
    },
  ] as any[],
  reminderLogs: [
    {
      id: 'log-1',
      reminder_id: 'rem-1',
      scheduled_time: '2026-10-02T08:00:00.000Z',
      status: 'completed',
      action_time: new Date().toISOString(),
    },
  ] as any[],
  healthInsurances: [
    {
      id: 'ins-grandpa',
      family_member_id: 'mem-grandpa',
      card_number: 'HT2797931829910',
      registered_hospital: 'Bệnh viện Tim Tâm Đức',
      expiry_date: '2027-12-31',
      card_image_url: null,
    },
    {
      id: 'ins-grandma',
      family_member_id: 'mem-grandma',
      card_number: 'HT2797931829911',
      registered_hospital: 'Bệnh viện Chợ Rẫy TP.HCM',
      expiry_date: '2027-12-31',
      card_image_url: null,
    },
    {
      id: 'ins-dad',
      family_member_id: 'mem-dad',
      card_number: 'DN4797931829912',
      registered_hospital: 'Bệnh viện Đa khoa Gò Vấp',
      expiry_date: '2028-12-31',
      card_image_url: null,
    },
    {
      id: 'ins-daughter',
      family_member_id: 'mem-daughter',
      card_number: 'TE1797931829915',
      registered_hospital: 'Bệnh viện Nhi Đồng 1',
      expiry_date: '2030-12-31',
      card_image_url: null,
    },
  ] as any[],
  medicalExpenses: [
    {
      id: 'exp-1',
      family_member_id: 'mem-grandpa',
      medical_record_id: 'rec-grandpa-1',
      category: 'Khám chuyên khoa',
      consultation_fee: 250000,
      lab_test_fee: 550000,
      medicine_fee: 450000,
      insurance_covered: 1000000,
      total_amount: 250000,
      expense_date: '2026-09-25',
      notes: 'BHYT chi trả 80% theo đúng tuyến',
      receipt_url: null,
      created_at: new Date().toISOString(),
    },
    {
      id: 'exp-2',
      family_member_id: 'mem-grandma',
      medical_record_id: 'rec-grandma-1',
      category: 'Tái khám & Thuốc',
      consultation_fee: 150000,
      lab_test_fee: 350000,
      medicine_fee: 300000,
      insurance_covered: 650000,
      total_amount: 150000,
      expense_date: '2026-09-20',
      notes: 'Xét nghiệm đường máu định kỳ',
      receipt_url: null,
      created_at: new Date().toISOString(),
    },
  ] as any[],
  aiConversations: [] as any[],
  treatmentRoadmaps: [] as any[],
  treatmentMedications: [] as any[],
  treatmentDoseLogs: [] as any[],
  vaccineSchedules: [] as any[],
};

// SQL Query Parser & In-Memory Executor Fallback
async function executeInMemoryQuery(text: string, params: any[] = []): Promise<{ rows: any[]; rowCount: number }> {
  const sql = text.trim();

  if (sql.includes('SELECT NOW()')) {
    return { rows: [{ db_time: new Date(), db_name: 'family_health_inmemory' }], rowCount: 1 };
  }

  if (sql.includes('SELECT id FROM users WHERE')) {
    const email = params[0];
    const phone = params[1];
    const found = inMemoryStore.users.find(
      (u) => (email && u.email === email) || (phone && u.phone === phone)
    );
    return { rows: found ? [{ id: found.id }] : [], rowCount: found ? 1 : 0 };
  }

  if (sql.includes('INSERT INTO users')) {
    const newUser = {
      id: crypto.randomUUID(),
      full_name: params[0],
      email: params[1],
      phone: params[2],
      password_hash: params[3],
      date_of_birth: null,
      gender: null,
      blood_type: null,
      height: null,
      weight: null,
      allergies: null,
      underlying_conditions: null,
      created_at: new Date().toISOString(),
    };
    inMemoryStore.users.push(newUser);

    const familyId = crypto.randomUUID();
    const newFam = {
      id: familyId,
      name: `Gia đình ${newUser.full_name}`,
      invite_code: crypto.randomBytes(3).toString('hex').toUpperCase(),
      created_by: newUser.id,
      created_at: new Date().toISOString(),
    };
    inMemoryStore.families.push(newFam);

    const newMember = {
      id: crypto.randomUUID(),
      family_id: familyId,
      user_id: newUser.id,
      display_name: newUser.full_name,
      role: 'owner',
      is_dependent: false,
      relationship: 'Chủ hộ',
      joined_at: new Date().toISOString(),
    };
    inMemoryStore.familyMembers.push(newMember);

    return { rows: [newUser], rowCount: 1 };
  }

  if (sql.includes('SELECT * FROM users WHERE email = $1 OR phone = $1')) {
    const account = params[0];
    const found = inMemoryStore.users.find((u) => u.email === account || u.phone === account);
    return { rows: found ? [found] : [], rowCount: found ? 1 : 0 };
  }

  if (sql.includes('SELECT id, full_name, email, phone')) {
    const userId = params[0];
    const found = inMemoryStore.users.find((u) => u.id === userId);
    return { rows: found ? [found] : [], rowCount: found ? 1 : 0 };
  }

  if (sql.includes('UPDATE users')) {
    const userId = params[8] || params[1];
    const user = inMemoryStore.users.find((u) => u.id === userId);
    if (user) {
      if (params.length >= 9) {
        if (params[0] !== null && params[0] !== undefined) user.full_name = params[0];
        if (params[1] !== null && params[1] !== undefined) user.date_of_birth = params[1];
        if (params[2] !== null && params[2] !== undefined) user.gender = params[2];
        if (params[3] !== null && params[3] !== undefined) user.blood_type = params[3];
        if (params[4] !== null && params[4] !== undefined) user.height = params[4];
        if (params[5] !== null && params[5] !== undefined) user.weight = params[5];
        if (params[6] !== null && params[6] !== undefined) user.allergies = params[6];
        if (params[7] !== null && params[7] !== undefined) user.underlying_conditions = params[7];
      }
      return { rows: [user], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  }

  if (sql.includes('SELECT id, name FROM families WHERE invite_code = $1')) {
    const code = (params[0] || '').toString().trim().toUpperCase();
    const found = inMemoryStore.families.find((f) => (f.invite_code || '').toUpperCase() === code);
    return { rows: found ? [{ id: found.id, name: found.name }] : [], rowCount: found ? 1 : 0 };
  }

  if (sql.includes('SELECT id FROM family_members WHERE family_id = $1 AND user_id = $2')) {
    const famId = params[0];
    const uId = params[1];
    const found = inMemoryStore.familyMembers.find((m) => m.family_id === famId && m.user_id === uId);
    return { rows: found ? [{ id: found.id }] : [], rowCount: found ? 1 : 0 };
  }

  if (sql.includes('FROM families WHERE id = $1')) {
    const famId = params[0];
    const found = inMemoryStore.families.find((f) => f.id === famId);
    return { rows: found ? [found] : [], rowCount: found ? 1 : 0 };
  }

  if (sql.includes('FROM family_members WHERE family_id = $1 AND user_id = $2')) {
    const famId = params[0];
    const uId = params[1];
    const found = inMemoryStore.familyMembers.find((m) => m.family_id === famId && m.user_id === uId);
    return { rows: found ? [{ id: found.id, role: found.role }] : [], rowCount: found ? 1 : 0 };
  }

  if (sql.includes('FROM family_members') && sql.includes('managed_by = $2')) {
    const famId = params[0];
    const uId = params[1];
    const found = inMemoryStore.familyMembers.find(
      (m) => m.family_id === famId && (m.user_id === uId || m.managed_by === uId)
    );
    return { rows: found ? [{ role: found.role }] : [], rowCount: found ? 1 : 0 };
  }

  if (sql.includes('FROM family_members fm') && sql.includes('JOIN families f')) {
    if (sql.includes('WHERE fm.id = $1')) {
      const memId = params[0];
      const fm = inMemoryStore.familyMembers.find((m) => m.id === memId);
      if (fm) {
        const fam = inMemoryStore.families.find((f) => f.id === fm.family_id) || { name: 'Gia đình' };
        const u = fm.user_id ? inMemoryStore.users.find((u) => u.id === fm.user_id) : (fm.managed_by ? inMemoryStore.users.find((u) => u.id === fm.managed_by) : null);
        return {
          rows: [{
            id: fm.id,
            display_name: fm.display_name,
            relationship: fm.relationship,
            full_name: fm.display_name,
            gender: u?.gender || 'Chưa rõ',
            date_of_birth: u?.date_of_birth || null,
            blood_type: u?.blood_type || 'O+',
            height: u?.height || 165,
            weight: u?.weight || 60,
            allergies: u?.allergies || 'Không',
            underlying_conditions: u?.underlying_conditions || 'Không',
            family_name: fam.name
          }],
          rowCount: 1
        };
      }
      return { rows: [], rowCount: 0 };
    }
    const userId = params[0];
    const userFamIds = inMemoryStore.familyMembers
      .filter((fm) => fm.user_id === userId || fm.managed_by === userId)
      .map((fm) => fm.family_id);
    const members = inMemoryStore.familyMembers.filter((fm) => userFamIds.includes(fm.family_id));
    const result = members.map((fm) => {
      const fam = inMemoryStore.families.find((f) => f.id === fm.family_id) || { name: 'Gia đình mặc định', invite_code: 'FH89AB' };
      const managerUser = fm.managed_by ? inMemoryStore.users.find((u) => u.id === fm.managed_by) : null;
      return {
        family_id: fm.family_id,
        family_name: fam.name,
        invite_code: fam.invite_code,
        member_id: fm.id,
        role: fm.role,
        display_name: fm.display_name,
        relationship: fm.relationship,
        is_dependent: fm.is_dependent || false,
        managed_by: fm.managed_by || null,
        manager_name: managerUser ? managerUser.full_name : null,
      };
    });
    return { rows: result, rowCount: result.length };
  }

  if (sql.includes('FROM family_members fm') && sql.includes('WHERE fm.family_id = $1')) {
    const famId = params[0];
    const members = inMemoryStore.familyMembers.filter((fm) => fm.family_id === famId);
    const result = members.map((fm) => {
      const managerUser = fm.managed_by ? inMemoryStore.users.find((u) => u.id === fm.managed_by) : null;
      return {
        member_id: fm.id,
        family_id: fm.family_id,
        user_id: fm.user_id,
        display_name: fm.display_name,
        role: fm.role,
        is_dependent: fm.is_dependent || false,
        managed_by: fm.managed_by || null,
        relationship: fm.relationship,
        joined_at: fm.joined_at,
        manager_name: managerUser ? managerUser.full_name : null,
      };
    });
    return { rows: result, rowCount: result.length };
  }

  if (sql.includes('INSERT INTO families')) {
    const newFam = {
      id: crypto.randomUUID(),
      name: params[0],
      invite_code: params[1],
      created_by: params[2],
      created_at: new Date().toISOString(),
    };
    inMemoryStore.families.push(newFam);
    return { rows: [newFam], rowCount: 1 };
  }

  if (sql.includes('INSERT INTO family_members')) {
    const isDependent = sql.includes('TRUE') || sql.includes('true') || params[4] === true;
    const isOwner = sql.includes("'owner'") || params[3] === 'owner';
    const newMem = {
      id: crypto.randomUUID(),
      family_id: params[0],
      user_id: isDependent ? null : params[1],
      display_name: isDependent ? params[1] : params[2],
      role: isOwner ? 'owner' : 'member',
      is_dependent: isDependent,
      managed_by: isDependent ? params[2] : null,
      relationship: params[params.length - 1] || 'Thành viên',
      joined_at: new Date().toISOString(),
    };
    inMemoryStore.familyMembers.push(newMem);
    return { rows: [newMem], rowCount: 1 };
  }

  if (sql.includes('INSERT INTO vital_signs')) {
    const newVital = {
      id: crypto.randomUUID(),
      family_member_id: params[0],
      recorded_by: params[1],
      systolic_bp: params[2],
      diastolic_bp: params[3],
      blood_glucose: params[4],
      glucose_state: params[5],
      heart_rate: params[6],
      temperature: params[7],
      temp_location: params[8],
      height: params[9],
      weight: params[10],
      bmi: params[11],
      warning_level: params[12] || 'normal',
      notes: params[13],
      measured_at: params[14] || new Date().toISOString(),
    };
    inMemoryStore.vitalSigns.push(newVital);
    return { rows: [newVital], rowCount: 1 };
  }

  if (sql.includes('UPDATE vital_signs')) {
    const id = params[13] || params[params.length - 1];
    const item = inMemoryStore.vitalSigns.find((v) => v.id === id);
    if (item) {
      if (params[0] !== null && params[0] !== undefined) item.systolic_bp = params[0];
      if (params[1] !== null && params[1] !== undefined) item.diastolic_bp = params[1];
      if (params[2] !== null && params[2] !== undefined) item.blood_glucose = params[2];
      if (params[3] !== null && params[3] !== undefined) item.glucose_state = params[3];
      if (params[4] !== null && params[4] !== undefined) item.heart_rate = params[4];
      if (params[5] !== null && params[5] !== undefined) item.temperature = params[5];
      if (params[6] !== null && params[6] !== undefined) item.temp_location = params[6];
      if (params[7] !== null && params[7] !== undefined) item.height = params[7];
      if (params[8] !== null && params[8] !== undefined) item.weight = params[8];
      if (params[9] !== null && params[9] !== undefined) item.bmi = params[9];
      if (params[10] !== null && params[10] !== undefined) item.warning_level = params[10];
      if (params[11] !== null && params[11] !== undefined) item.notes = params[11];
      if (params[12] !== null && params[12] !== undefined) item.measured_at = params[12];
      return { rows: [item], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  }

  if (sql.includes('DELETE FROM vital_signs')) {
    const id = params[0];
    const prevLen = inMemoryStore.vitalSigns.length;
    const item = inMemoryStore.vitalSigns.find((v) => v.id === id);
    inMemoryStore.vitalSigns = inMemoryStore.vitalSigns.filter((v) => v.id !== id);
    const count = prevLen - inMemoryStore.vitalSigns.length;
    return { rows: item ? [item] : [], rowCount: count };
  }

  if (sql.includes('FROM vital_signs')) {
    const memberId = params[0];
    const list = inMemoryStore.vitalSigns
      .filter((v) => v.family_member_id === memberId || v.id === memberId)
      .sort((a, b) => new Date(b.measured_at).getTime() - new Date(a.measured_at).getTime());
    return { rows: list, rowCount: list.length };
  }

  if (sql.includes('INSERT INTO medical_records')) {
    const newRecord = {
      id: crypto.randomUUID(),
      family_member_id: params[0],
      recorded_by: params[1],
      medical_facility: params[2],
      record_type: params[3],
      reason_for_visit: params[4],
      preliminary_diagnosis: params[5],
      doctor_conclusion: params[6],
      document_image_url: params[7],
      examination_date: params[8],
      created_at: new Date().toISOString(),
    };
    inMemoryStore.medicalRecords.push(newRecord);
    return { rows: [newRecord], rowCount: 1 };
  }

  if (sql.includes('UPDATE medical_records')) {
    const id = params[7] || params[params.length - 1];
    const record = inMemoryStore.medicalRecords.find((r) => r.id === id);
    if (record) {
      if (params[0] !== null && params[0] !== undefined) record.medical_facility = params[0];
      if (params[1] !== null && params[1] !== undefined) record.record_type = params[1];
      if (params[2] !== null && params[2] !== undefined) record.reason_for_visit = params[2];
      if (params[3] !== undefined) record.preliminary_diagnosis = params[3];
      if (params[4] !== undefined) record.doctor_conclusion = params[4];
      if (params[5] !== undefined) record.document_image_url = params[5];
      if (params[6] !== null && params[6] !== undefined) record.examination_date = params[6];
      return { rows: [record], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  }

  if (sql.includes('DELETE FROM medications')) {
    const recordId = params[0];
    const presIds = inMemoryStore.prescriptions.filter((p) => p.medical_record_id === recordId).map((p) => p.id);
    const prevLen = inMemoryStore.medications.length;
    inMemoryStore.medications = inMemoryStore.medications.filter((m) => !presIds.includes(m.prescription_id));
    return { rows: [], rowCount: prevLen - inMemoryStore.medications.length };
  }

  if (sql.includes('DELETE FROM prescriptions')) {
    const recordId = params[0];
    const prevLen = inMemoryStore.prescriptions.length;
    inMemoryStore.prescriptions = inMemoryStore.prescriptions.filter((p) => p.medical_record_id !== recordId);
    return { rows: [], rowCount: prevLen - inMemoryStore.prescriptions.length };
  }

  if (sql.includes('INSERT INTO medical_expenses')) {
    const newExp = {
      id: crypto.randomUUID(),
      family_member_id: params[0],
      medical_record_id: params[1],
      category: params[2],
      consultation_fee: params[3],
      lab_test_fee: params[4],
      medicine_fee: params[5],
      insurance_covered: params[6],
      total_amount: params[7],
      expense_date: params[8],
      notes: params[9],
      receipt_url: params[10],
      created_at: new Date().toISOString(),
    };
    inMemoryStore.medicalExpenses.push(newExp);
    return { rows: [newExp], rowCount: 1 };
  }

  if ((sql.includes('FROM medical_expenses WHERE family_member_id = $1') || (sql.includes('FROM medical_expenses') && sql.includes('family_member_id = $1'))) && !sql.includes('FROM medical_records')) {
    const memId = params[0];
    const list = inMemoryStore.medicalExpenses.filter((e) => e.family_member_id === memId);
    if (sql.includes('COALESCE(SUM(')) {
      const total_consultation = list.reduce((sum, e) => sum + (Number(e.consultation_fee) || 0), 0);
      const total_lab_tests = list.reduce((sum, e) => sum + (Number(e.lab_test_fee) || 0), 0);
      const total_medicine = list.reduce((sum, e) => sum + (Number(e.medicine_fee) || 0), 0);
      const total_insurance_saved = list.reduce((sum, e) => sum + (Number(e.insurance_covered) || 0), 0);
      const total_out_of_pocket = list.reduce((sum, e) => sum + (Number(e.total_amount) || 0), 0);
      return {
        rows: [{
          total_consultation,
          total_lab_tests,
          total_medicine,
          total_insurance_saved,
          total_out_of_pocket
        }],
        rowCount: 1
      };
    }
    return { rows: list, rowCount: list.length };
  }

  if (sql.includes('FROM medical_expenses me') && sql.includes('JOIN family_members fm')) {
    const famId = params[0];
    const famMembers = inMemoryStore.familyMembers.filter((m) => m.family_id === famId);
    const memIds = famMembers.map((m) => m.id);
    const list = inMemoryStore.medicalExpenses.filter((e) => memIds.includes(e.family_member_id));
    const total_consultation = list.reduce((sum, e) => sum + (Number(e.consultation_fee) || 0), 0);
    const total_lab_tests = list.reduce((sum, e) => sum + (Number(e.lab_test_fee) || 0), 0);
    const total_medicine = list.reduce((sum, e) => sum + (Number(e.medicine_fee) || 0), 0);
    const total_insurance_covered = list.reduce((sum, e) => sum + (Number(e.insurance_covered) || 0), 0);
    const total_out_of_pocket = list.reduce((sum, e) => sum + (Number(e.total_amount) || 0), 0);
    return {
      rows: [{
        total_consultation,
        total_lab_tests,
        total_medicine,
        total_insurance_covered,
        total_out_of_pocket
      }],
      rowCount: 1
    };
  }

  if (sql.includes('FROM family_members fm') && sql.includes('LEFT JOIN medical_expenses me')) {
    const famId = params[0];
    const famMembers = inMemoryStore.familyMembers.filter((m) => m.family_id === famId);
    const rows = famMembers.map((m) => {
      const expenses = inMemoryStore.medicalExpenses.filter((e) => e.family_member_id === m.id);
      const member_total = expenses.reduce((sum, e) => sum + (Number(e.total_amount) || 0), 0);
      return {
        member_id: m.id,
        display_name: m.display_name,
        member_total
      };
    });
    return { rows, rowCount: rows.length };
  }

  if (sql.includes('FROM health_insurances WHERE family_member_id = $1') || sql.includes('FROM health_insurances') && sql.includes('WHERE family_member_id = $1')) {
    const memId = params[0];
    const item = inMemoryStore.healthInsurances.find((h) => h.family_member_id === memId);
    return { rows: item ? [item] : [], rowCount: item ? 1 : 0 };
  }

  if (sql.includes('INSERT INTO health_insurances')) {
    const newIns = {
      id: crypto.randomUUID(),
      family_member_id: params[0],
      card_number: params[1],
      registered_hospital: params[2],
      expiry_date: params[3],
      card_image_url: params[4] || null,
    };
    inMemoryStore.healthInsurances.push(newIns);
    return { rows: [newIns], rowCount: 1 };
  }

  if (sql.includes('UPDATE health_insurances')) {
    const memId = params[4];
    const item = inMemoryStore.healthInsurances.find((h) => h.family_member_id === memId);
    if (item) {
      item.card_number = params[0];
      item.registered_hospital = params[1];
      item.expiry_date = params[2];
      item.card_image_url = params[3];
      return { rows: [item], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  }

  if (sql.includes('DELETE FROM medical_records')) {
    const id = params[0];
    const prevLen = inMemoryStore.medicalRecords.length;
    const item = inMemoryStore.medicalRecords.find((r) => r.id === id);
    inMemoryStore.medicalRecords = inMemoryStore.medicalRecords.filter((r) => r.id !== id);
    const count = prevLen - inMemoryStore.medicalRecords.length;
    return { rows: item ? [item] : [], rowCount: count };
  }

  if (sql.includes('INSERT INTO prescriptions')) {
    const newPres = {
      id: crypto.randomUUID(),
      medical_record_id: params[0],
      prescription_name: params[1],
      created_at: new Date().toISOString(),
    };
    inMemoryStore.prescriptions.push(newPres);
    return { rows: [newPres], rowCount: 1 };
  }

  if (sql.includes('INSERT INTO medications')) {
    const newMed = {
      id: crypto.randomUUID(),
      prescription_id: params[0],
      name: params[1],
      dosage: params[2],
      frequency: params[3],
      timing: params[4],
      instructions: params[5],
      start_date: params[6],
      end_date: params[7],
    };
    inMemoryStore.medications.push(newMed);
    return { rows: [newMed], rowCount: 1 };
  }

  if (sql.includes('FROM medical_records mr')) {
    const memberId = params[0];
    const records = inMemoryStore.medicalRecords.filter((r) => r.family_member_id === memberId || r.id === memberId);
    const result = records.map((r) => {
      const pres = inMemoryStore.prescriptions.filter((p) => p.medical_record_id === r.id).map((p) => ({
        ...p,
        medications: inMemoryStore.medications.filter((m) => m.prescription_id === p.id),
      }));
      const exp = inMemoryStore.medicalExpenses.find((e) => e.medical_record_id === r.id);
      return {
        ...r,
        recorder_name: 'Bác sĩ / Người giám hộ',
        prescriptions: pres,
        expense: exp || null,
      };
    });
    return { rows: result, rowCount: result.length };
  }

  if (sql.includes('INSERT INTO reminders')) {
    const newRem = {
      id: crypto.randomUUID(),
      family_member_id: params[0],
      created_by: params[1],
      reminder_type: params[2],
      title: params[3],
      notes: params[4],
      frequency_type: params[5],
      reminder_times: params[6],
      start_date: params[7] ?? null,
      end_date: params[8] ?? null,
      custom_days: params[9] ?? null,
      is_active: true,
      created_at: new Date().toISOString(),
    };
    inMemoryStore.reminders.push(newRem);
    return { rows: [newRem], rowCount: 1 };
  }

  if (sql.includes('FROM reminders r')) {
    const memberId = params[0];
    const list = inMemoryStore.reminders.filter((r) => r.family_member_id === memberId && r.is_active !== false);
    const result = list.map((r) => ({
      ...r,
      creator_name: 'Chủ hộ',
      recent_logs: inMemoryStore.reminderLogs.filter((l) => l.reminder_id === r.id),
    }));
    return { rows: result, rowCount: result.length };
  }

  if (sql.includes('UPDATE reminders')) {
    const reminderId = params[params.length - 1];
    const remIndex = inMemoryStore.reminders.findIndex((r) => r.id === reminderId);
    if (remIndex !== -1) {
      const rem = inMemoryStore.reminders[remIndex];
      if (params[0] !== undefined && params[0] !== null) rem.reminder_type = params[0];
      if (params[1] !== undefined && params[1] !== null) rem.title = params[1];
      if (params[2] !== undefined && params[2] !== null) rem.notes = params[2];
      if (params[3] !== undefined && params[3] !== null) rem.frequency_type = params[3];
      if (params[4] !== undefined && params[4] !== null) rem.reminder_times = params[4];
      if (params[5] !== undefined && params[5] !== null) rem.is_active = params[5];
      if (params.length > 7) {
        if (params[6] !== undefined && params[6] !== null) rem.start_date = params[6];
        if (params[3] === 'none') {
          rem.end_date = params[6] ?? rem.start_date;
          rem.custom_days = null;
        } else {
          if (params[8]) rem.end_date = null;
          else if (params[7] !== undefined && params[7] !== null) rem.end_date = params[7];
          rem.custom_days = params[3] === 'custom' ? params[9] : params[3] ? null : rem.custom_days;
        }
      }
      return { rows: [rem], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  }

  if (sql.includes('DELETE FROM reminders')) {
    const reminderId = params[0];
    const remIndex = inMemoryStore.reminders.findIndex((r) => r.id === reminderId);
    if (remIndex !== -1) {
      inMemoryStore.reminders[remIndex].is_active = false;
      const deleted = inMemoryStore.reminders.splice(remIndex, 1)[0];
      return { rows: [deleted], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  }

  if (sql.includes('INSERT INTO reminder_logs')) {
    const newLog = {
      id: crypto.randomUUID(),
      reminder_id: params[0],
      scheduled_time: params[1],
      status: params[2],
      action_time: new Date().toISOString(),
    };
    inMemoryStore.reminderLogs.push(newLog);
    return { rows: [newLog], rowCount: 1 };
  }

  if (sql.includes('DELETE FROM family_members')) {
    const memberId = params[0];
    const prevLen = inMemoryStore.familyMembers.length;
    inMemoryStore.familyMembers = inMemoryStore.familyMembers.filter((m) => m.id !== memberId);
    return { rows: [], rowCount: prevLen - inMemoryStore.familyMembers.length };
  }

  if (sql.includes('DELETE FROM families')) {
    const famId = params[0];
    inMemoryStore.families = inMemoryStore.families.filter((f) => f.id !== famId);
    inMemoryStore.familyMembers = inMemoryStore.familyMembers.filter((m) => m.family_id !== famId);
    return { rows: [], rowCount: 1 };
  }

  if (sql.includes('UPDATE family_members') && sql.includes('display_name')) {
    const dispName = params[0];
    const rel = params[1];
    const memId = params[2];
    const m = inMemoryStore.familyMembers.find((item) => item.id === memId);
    if (m) {
      m.display_name = dispName;
      if (rel) m.relationship = rel;
    }
    return { rows: m ? [m] : [], rowCount: m ? 1 : 0 };
  }

  if (sql.includes('FROM family_members') && sql.includes('WHERE fm.id = $1')) {
    const memId = params[0];
    const m = inMemoryStore.familyMembers.find((item) => item.id === memId);
    if (m) {
      const fam = inMemoryStore.families.find((f) => f.id === m.family_id) || { name: 'Gia đình' };
      return { rows: [{ ...m, family_name: fam.name }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  }

  if (sql.includes('UPDATE family_members SET role')) {
    const newRole = params[0];
    const memberId = params[1];
    const m = inMemoryStore.familyMembers.find((item) => item.id === memberId);
    if (m) m.role = newRole;
    return { rows: m ? [m] : [], rowCount: m ? 1 : 0 };
  }

  if (sql.includes('UPDATE family_members SET managed_by')) {
    const newMgr = params[0];
    const memberId = params[1];
    const m = inMemoryStore.familyMembers.find((item) => item.id === memberId);
    if (m) m.managed_by = newMgr;
    return { rows: m ? [m] : [], rowCount: m ? 1 : 0 };
  }

  if (sql.includes('SELECT role FROM family_members') || sql.includes('SELECT id, role FROM family_members')) {
    const famId = params[0];
    const uId = params[1];
    const found = inMemoryStore.familyMembers.find((m) => m.family_id === famId && m.user_id === uId);
    return { rows: found ? [found] : [], rowCount: found ? 1 : 0 };
  }

  if (sql.includes('FROM ai_conversations')) {
    const userId = params[0];
    const list = inMemoryStore.aiConversations.filter((c) => c.user_id === userId);
    return { rows: list, rowCount: list.length };
  }

  return { rows: [], rowCount: 0 };
}

// Intercept Query Wrapper
const originalQuery = pool.query.bind(pool);
(pool as any).query = async function (text: string | any, params?: any[], callback?: any) {
  if (typeof params === 'function') {
    callback = params;
    params = undefined;
  }
  let sqlText = typeof text === 'string' ? text : text?.text || '';
  let sqlParams = params || (typeof text === 'object' ? text?.values : []);

  if (isPgConnected) {
    try {
      const res = await originalQuery(sqlText, sqlParams);
      if (callback) callback(null, res);
      return res;
    } catch (err) {
      console.warn('PostgreSQL query error, falling back to In-Memory store:', (err as Error).message);
      const res = await executeInMemoryQuery(sqlText, sqlParams);
      if (callback) callback(null, res);
      return res;
    }
  }
  const res = await executeInMemoryQuery(sqlText, sqlParams);
  if (callback) callback(null, res);
  return res;
};

// Client Connect Interceptor cho Transaction (BEGIN, COMMIT, ROLLBACK)
const originalConnect = pool.connect.bind(pool);
(pool as any).connect = function (...args: any[]) {
  if (typeof args[0] === 'function') {
    return (originalConnect as any)(...args);
  }
  if (isPgConnected) {
    return originalConnect();
  }
  return Promise.resolve({
    query: async (text: string | any, params?: any[]) => {
      let sqlText = typeof text === 'string' ? text : text?.text || '';
      let sqlParams = params || (typeof text === 'object' ? text?.values : []);
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(sqlText.trim().toUpperCase())) {
        return { rows: [], rowCount: 0 };
      }
      return await executeInMemoryQuery(sqlText, sqlParams);
    },
    release: () => {},
  });
};
