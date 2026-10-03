const { Pool } = require('pg');
const bcrypt = require('bcrypt');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function migrateAndSeed() {
  const client = await pool.connect();
  try {
    console.log('🔄 Bắt đầu tạo bảng cơ sở dữ liệu trên Neon Cloud PostgreSQL...');

    await client.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp";`);

    await client.query(`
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
        joined_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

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
        expense_date DATE NOT NULL,
        category VARCHAR(100) DEFAULT 'Khám bệnh',
        notes TEXT,
        receipt_url TEXT
      );

      CREATE TABLE IF NOT EXISTS ai_conversations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role VARCHAR(10),
        content TEXT NOT NULL,
        intent VARCHAR(50),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    console.log('✅ Khởi tạo toàn bộ các bảng trên Neon Cloud thành công!');

    // Kiểm tra xem đã có user demo chưa
    const checkUser = await client.query('SELECT id FROM users WHERE email = $1', ['demo@familyhealth.vn']);
    let userId;

    if (checkUser.rows.length === 0) {
      console.log('🌱 Đang chèn dữ liệu mẫu gia đình 3 thế hệ (6 thành viên)...');
      const hash = await bcrypt.hash('123456', 10);
      const userRes = await client.query(`
        INSERT INTO users (full_name, email, phone, password_hash, date_of_birth, gender, blood_type, height, weight, allergies, underlying_conditions)
        VALUES ('Trần Văn Bố', 'demo@familyhealth.vn', '0901234567', $1, '1982-05-15', 'male', 'O+', 172, 68, 'Dị ứng phấn hoa nhẹ', 'Sức khỏe tốt')
        RETURNING id;
      `, [hash]);
      userId = userRes.rows[0].id;

      // Tạo gia đình
      const famRes = await client.query(`
        INSERT INTO families (name, invite_code, created_by)
        VALUES ('Gia đình 3 Thế Hệ Hạnh Phúc', 'FH8888', $1)
        RETURNING id;
      `, [userId]);
      const familyId = famRes.rows[0].id;

      // Tạo 6 thành viên 3 thế hệ
      const mDad = await client.query(`
        INSERT INTO family_members (family_id, user_id, display_name, role, is_dependent, relationship)
        VALUES ($1, $2, 'Bố (Chủ hộ - 42 tuổi)', 'owner', FALSE, 'Bố') RETURNING id;
      `, [familyId, userId]);

      const mGrandpa = await client.query(`
        INSERT INTO family_members (family_id, user_id, display_name, role, is_dependent, managed_by, relationship)
        VALUES ($1, NULL, 'Ông Nội (Trần Văn Cụ - 75 tuổi)', 'member', TRUE, $2, 'Ông Nội') RETURNING id;
      `, [familyId, userId]);

      const mGrandma = await client.query(`
        INSERT INTO family_members (family_id, user_id, display_name, role, is_dependent, managed_by, relationship)
        VALUES ($1, NULL, 'Bà Nội (Nguyễn Thị Cụ - 72 tuổi)', 'member', TRUE, $2, 'Bà Nội') RETURNING id;
      `, [familyId, userId]);

      const mMom = await client.query(`
        INSERT INTO family_members (family_id, user_id, display_name, role, is_dependent, managed_by, relationship)
        VALUES ($1, NULL, 'Mẹ (Lê Thị Mẹ - 40 tuổi)', 'deputy', FALSE, $2, 'Mẹ / Vợ') RETURNING id;
      `, [familyId, userId]);

      const mSon = await client.query(`
        INSERT INTO family_members (family_id, user_id, display_name, role, is_dependent, managed_by, relationship)
        VALUES ($1, NULL, 'Con Trai (Trần Văn Con - 16 tuổi)', 'member', TRUE, $2, 'Con Trai') RETURNING id;
      `, [familyId, userId]);

      const mDaughter = await client.query(`
        INSERT INTO family_members (family_id, user_id, display_name, role, is_dependent, managed_by, relationship)
        VALUES ($1, NULL, 'Con Gái Út (Trần Thị Út - 8 tuổi)', 'member', TRUE, $2, 'Con Gái') RETURNING id;
      `, [familyId, userId]);

      // Vitals Ông Nội (Tăng huyết áp)
      await client.query(`
        INSERT INTO vital_signs (family_member_id, recorded_by, systolic_bp, diastolic_bp, heart_rate, temperature, height, weight, bmi, warning_level, notes)
        VALUES ($1, $2, 165, 102, 88, 37.0, 165, 60, 22.04, 'warning', 'Huyết áp cao buổi sáng, chóng mặt');
      `, [mGrandpa.rows[0].id, userId]);

      // Vitals Bà Nội (Đái tháo đường)
      await client.query(`
        INSERT INTO vital_signs (family_member_id, recorded_by, systolic_bp, diastolic_bp, blood_glucose, glucose_state, heart_rate, temperature, height, weight, bmi, warning_level, notes)
        VALUES ($1, $2, 135, 85, 8.2, 'postprandial', 76, 36.6, 155, 56, 23.31, 'warning', 'Đường huyết sau ăn tăng nhẹ');
      `, [mGrandma.rows[0].id, userId]);

      // Vitals Bố
      await client.query(`
        INSERT INTO vital_signs (family_member_id, recorded_by, systolic_bp, diastolic_bp, blood_glucose, heart_rate, temperature, height, weight, bmi, warning_level, notes)
        VALUES ($1, $2, 118, 78, 5.2, 72, 36.8, 172, 68, 22.99, 'normal', 'Sức khỏe ổn định');
      `, [mDad.rows[0].id, userId]);

      // Bệnh án Ông Nội
      const recGrandpa = await client.query(`
        INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, examination_date)
        VALUES ($1, $2, 'Bệnh viện Tim Tâm Đức', 'Khám Tim Mạch', 'Tức ngực, huyết áp dao động', 'Tăng huyết áp vô căn độ 2', 'Kiểm soát HA < 130/80, hạn chế muối', '2026-09-25')
        RETURNING id;
      `, [mGrandpa.rows[0].id, userId]);

      const presGrandpa = await client.query(`
        INSERT INTO prescriptions (medical_record_id, prescription_name)
        VALUES ($1, 'Đơn thuốc Điều trị Tăng huyết áp') RETURNING id;
      `, [recGrandpa.rows[0].id]);

      await client.query(`
        INSERT INTO medications (prescription_id, name, dosage, frequency, timing, instructions, start_date, end_date)
        VALUES 
          ($1, 'Amlodipine', '5mg', '1 viên / sáng', '["08:00"]'::jsonb, 'Uống sau ăn', '2026-09-25', '2026-10-25'),
          ($1, 'Losartan', '50mg', '1 viên / sáng', '["08:00"]'::jsonb, 'Uống cùng Amlodipine', '2026-09-25', '2026-10-25');
      `, [presGrandpa.rows[0].id]);

      // Nhắc nhở uống thuốc Ông Nội
      await client.query(`
        INSERT INTO reminders (family_member_id, created_by, reminder_type, title, notes, frequency_type, reminder_times)
        VALUES ($1, $2, 'medication', 'Uống thuốc Amlodipine 5mg & Losartan 50mg', 'Uống sau bữa sáng', 'daily', ARRAY['08:00'::time]);
      `, [mGrandpa.rows[0].id, userId]);

      // Thẻ BHYT Ông Nội
      await client.query(`
        INSERT INTO health_insurances (family_member_id, card_number, registered_hospital, expiry_date)
        VALUES ($1, 'HT2797931829910', 'Bệnh viện Tim Tâm Đức', '2027-12-31');
      `, [mGrandpa.rows[0].id]);

      // Chi phí y tế
      await client.query(`
        INSERT INTO medical_expenses (family_member_id, medical_record_id, category, consultation_fee, lab_test_fee, medicine_fee, insurance_covered, total_amount, expense_date, notes)
        VALUES ($1, $2, 'Khám chuyên khoa', 250000, 550000, 450000, 1000000, 250000, '2026-09-25', 'BHYT chi trả 80% đúng tuyến');
      `, [mGrandpa.rows[0].id, recGrandpa.rows[0].id]);

      console.log('✅ Đã nạp thành công dữ liệu mẫu 6 thành viên 3 thế hệ lên Cloud DB!');
    } else {
      console.log('ℹ️ Người dùng demo@familyhealth.vn đã tồn tại trên Cloud DB.');
    }

    console.log('🎉 TẤT CẢ ĐÃ HOÀN TẤT VÀ SẴN SÀNG CHO NHIỀU MÁY KẾT NỐI CHUNG!');
  } catch (err) {
    console.error('❌ Lỗi khi khởi tạo database:', err);
  } finally {
    client.release();
    await pool.end();
  }
}

migrateAndSeed();
