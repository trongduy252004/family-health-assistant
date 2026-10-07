const { Client } = require('pg');
const dotenv = require('dotenv');
const path = require('path');
const bcrypt = require('bcrypt');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const connectionString = process.env.DATABASE_URL;

async function seed3Generations() {
  console.log('🚀 Đang khởi tạo bộ Mock Data: Gia Đình 3 Thế Hệ Kiểu Mẫu...');
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  try {
    await client.connect();

    // Đảm bảo schema mới nhất đã được áp dụng
    await client.query(`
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
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      ALTER TABLE vital_signs ADD COLUMN IF NOT EXISTS spo2 INT;
      ALTER TABLE family_members ALTER COLUMN role TYPE VARCHAR(50);
      ALTER TABLE family_members ALTER COLUMN relationship TYPE VARCHAR(50);
    `);

    // 1. Tạo hoặc lấy tài khoản Chủ hộ Bố Cường & Mẹ Dung
    const hashedPassword = await bcrypt.hash('123456', 10);

    let fatherUser = (await client.query(`SELECT id, email FROM users WHERE email = 'bo.cuong@familyhealth.vn'`)).rows[0];
    if (!fatherUser) {
      const res = await client.query(`
        INSERT INTO users (email, password_hash, full_name, phone, date_of_birth, gender)
        VALUES ('bo.cuong@familyhealth.vn', $1, 'Nguyễn Văn Cường', '0912345678', '1980-05-10', 'male')
        RETURNING id, email;
      `, [hashedPassword]);
      fatherUser = res.rows[0];
      console.log('✅ Đã tạo user Bố Cường (Chủ hộ): bo.cuong@familyhealth.vn / 123456');
    }

    let motherUser = (await client.query(`SELECT id, email FROM users WHERE email = 'me.dung@familyhealth.vn'`)).rows[0];
    if (!motherUser) {
      const res = await client.query(`
        INSERT INTO users (email, password_hash, full_name, phone, date_of_birth, gender)
        VALUES ('me.dung@familyhealth.vn', $1, 'Lê Thị Dung', '0912345679', '1983-11-25', 'female')
        RETURNING id, email;
      `, [hashedPassword]);
      motherUser = res.rows[0];
      console.log('✅ Đã tạo user Mẹ Dung (Người chăm sóc): me.dung@familyhealth.vn / 123456');
    }

    // Tạo user cho Ông Cụ An (để lưu DOB 1951-03-15)
    let grandpaUser = (await client.query(`SELECT id FROM users WHERE email = 'ong.an@familyhealth.vn'`)).rows[0];
    if (!grandpaUser) {
      const res = await client.query(`
        INSERT INTO users (email, password_hash, full_name, phone, date_of_birth, gender, blood_type)
        VALUES ('ong.an@familyhealth.vn', $1, 'Nguyễn Văn An', '0903333331', '1951-03-15', 'male', 'O+')
        RETURNING id;
      `, [hashedPassword]);
      grandpaUser = res.rows[0];
    }

    // Tạo user cho Bé Bông (để lưu DOB 2025-04-01 tính vaccine)
    let babyUser = (await client.query(`SELECT id FROM users WHERE email = 'be.bong@familyhealth.vn'`)).rows[0];
    if (!babyUser) {
      const res = await client.query(`
        INSERT INTO users (email, password_hash, full_name, date_of_birth, gender, blood_type)
        VALUES ('be.bong@familyhealth.vn', $1, 'Nguyễn Bảo Bông', '2025-04-01', 'female', 'B+')
        RETURNING id;
      `, [hashedPassword]);
      babyUser = res.rows[0];
    }

    // 2. Tạo hoặc lấy Family: Gia Đình 3 Thế Hệ Hạnh Phúc (Invite code: 3GEN88)
    let family = (await client.query(`SELECT id FROM families WHERE invite_code = '3GEN88'`)).rows[0];
    if (!family) {
      const res = await client.query(`
        INSERT INTO families (name, invite_code, created_by)
        VALUES ('Gia Đình 3 Thế Hệ Hạnh Phúc', '3GEN88', $1)
        RETURNING id;
      `, [fatherUser.id]);
      family = res.rows[0];
      console.log('✅ Đã tạo nhóm gia đình: Gia Đình 3 Thế Hệ Hạnh Phúc (Mã mời: 3GEN88)');
    }
    const familyId = family.id;

    // 3. Chuẩn hóa & tạo các thành viên theo chuẩn Quan hệ & RBAC
    // Bố Cường (Owner / Bố)
    let memFather = (await client.query(`SELECT id FROM family_members WHERE family_id = $1 AND relationship = 'Bố'`, [familyId])).rows[0];
    if (!memFather) {
      const res = await client.query(`
        INSERT INTO family_members (family_id, user_id, display_name, relationship, role, is_dependent)
        VALUES ($1, $2, 'Nguyễn Văn Cường (Bố)', 'Bố', 'owner', false)
        RETURNING id;
      `, [familyId, fatherUser.id]);
      memFather = res.rows[0];
    }

    // Mẹ Dung (Caregiver / Mẹ)
    let memMother = (await client.query(`SELECT id FROM family_members WHERE family_id = $1 AND relationship = 'Mẹ'`, [familyId])).rows[0];
    if (!memMother) {
      const res = await client.query(`
        INSERT INTO family_members (family_id, user_id, display_name, relationship, role, is_dependent)
        VALUES ($1, $2, 'Lê Thị Dung (Mẹ)', 'Mẹ', 'caregiver', false)
        RETURNING id;
      `, [familyId, motherUser.id]);
      memMother = res.rows[0];
    }

    // Ông Cụ An (Monitored member / Ông / 75 tuổi)
    let memGrandpa = (await client.query(`SELECT id FROM family_members WHERE family_id = $1 AND relationship = 'Ông'`, [familyId])).rows[0];
    if (!memGrandpa) {
      const res = await client.query(`
        INSERT INTO family_members (family_id, user_id, display_name, relationship, role, is_dependent, managed_by)
        VALUES ($1, $2, 'Cụ Nguyễn Văn An (Ông)', 'Ông', 'monitored_member', true, $3)
        RETURNING id;
      `, [familyId, grandpaUser.id, motherUser.id]);
      memGrandpa = res.rows[0];
      console.log('✅ Đã tạo hồ sơ Ông Cụ An (75 tuổi, Quan hệ: Ông, Vai trò: Thành viên được theo dõi)');
    }

    // Bà Cụ Bình (Monitored member / Bà / 72 tuổi)
    let memGrandma = (await client.query(`SELECT id FROM family_members WHERE family_id = $1 AND relationship = 'Bà'`, [familyId])).rows[0];
    if (!memGrandma) {
      const res = await client.query(`
        INSERT INTO family_members (family_id, display_name, relationship, role, is_dependent, managed_by)
        VALUES ($1, 'Cụ Trần Thị Bình (Bà)', 'Bà', 'monitored_member', true, $2)
        RETURNING id;
      `, [familyId, motherUser.id]);
      memGrandma = res.rows[0];
    }

    // Con Trai Đức (Member / Con / 16 tuổi)
    let memSon = (await client.query(`SELECT id FROM family_members WHERE family_id = $1 AND relationship = 'Con'`, [familyId])).rows[0];
    if (!memSon) {
      const res = await client.query(`
        INSERT INTO family_members (family_id, display_name, relationship, role, is_dependent, managed_by)
        VALUES ($1, 'Nguyễn Minh Đức (Con trai)', 'Con', 'member', false, $2)
        RETURNING id;
      `, [familyId, fatherUser.id]);
      memSon = res.rows[0];
    }

    // Cháu Bé Bông (Monitored member / Cháu / 18 tháng tuổi)
    let memBaby = (await client.query(`SELECT id FROM family_members WHERE family_id = $1 AND relationship = 'Cháu'`, [familyId])).rows[0];
    if (!memBaby) {
      const res = await client.query(`
        INSERT INTO family_members (family_id, user_id, display_name, relationship, role, is_dependent, managed_by)
        VALUES ($1, $2, 'Bé Bảo Bông (Cháu gái)', 'Cháu', 'monitored_member', true, $3)
        RETURNING id;
      `, [familyId, babyUser.id, motherUser.id]);
      memBaby = res.rows[0];
      console.log('✅ Đã tạo hồ sơ Bé Bảo Bông (18 tháng tuổi, Quan hệ: Cháu, DOB: 2025-04-01)');
    }

    // 4. CHÈN 30 NGÀY DỮ LIỆU ĐO HUYẾT ÁP & NHỊP TIM THỰC TẾ CHO ÔNG CỤ AN (75 TUỔI)
    console.log('🩺 Đang tạo 30 ngày sinh hiệu huyết áp & nhịp tim thực tế cho Ông Cụ An...');
    await client.query(`DELETE FROM vital_signs WHERE family_member_id = $1`, [memGrandpa.id]);

    const baseDate = new Date();
    for (let dayOffset = 30; dayOffset >= 0; dayOffset--) {
      const d = new Date(baseDate);
      d.setDate(d.getDate() - dayOffset);
      const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

      // Đo buổi sáng 07:30
      const morningSys = 125 + Math.floor(Math.sin(dayOffset * 0.8) * 12) + (dayOffset % 5 === 0 ? 10 : 0);
      const morningDia = 75 + Math.floor(Math.cos(dayOffset * 0.8) * 8);
      const morningHr = 70 + (dayOffset % 7);
      const morningWarningLevel = morningSys >= 140 ? 'warning' : 'normal';

      await client.query(`
        INSERT INTO vital_signs (family_member_id, recorded_by, systolic_bp, diastolic_bp, heart_rate, spo2, warning_level, measured_at, notes)
        VALUES ($1, $2, $3, $4, $5, 98, $6, $7, $8)
      `, [
        memGrandpa.id,
        fatherUser.id,
        morningSys,
        morningDia,
        morningHr,
        morningWarningLevel,
        `${ymd}T07:30:00Z`,
        'Đo buổi sáng sau khi ngủ dậy 15 phút, nghỉ ngơi tĩnh'
      ]);

      // Đo buổi tối 19:30
      const eveningSys = morningSys - 4 + (dayOffset % 3);
      const eveningDia = morningDia - 3;
      const eveningHr = 72 + (dayOffset % 4);
      const eveningWarningLevel = eveningSys >= 140 ? 'warning' : 'normal';

      await client.query(`
        INSERT INTO vital_signs (family_member_id, recorded_by, systolic_bp, diastolic_bp, heart_rate, spo2, warning_level, measured_at, notes)
        VALUES ($1, $2, $3, $4, $5, 97, $6, $7, $8)
      `, [
        memGrandpa.id,
        fatherUser.id,
        eveningSys,
        eveningDia,
        eveningHr,
        eveningWarningLevel,
        `${ymd}T19:30:00Z`,
        'Đo buổi tối trước khi uống thuốc tim mạch'
      ]);
    }
    console.log('✅ Đã nạp thành công 60 bản ghi đo Huyết áp & Nhịp tim trong 30 ngày cho Ông Cụ An!');

    // 5. CHÈN ĐƠN THUỐC TIM MẠCH THEO ĐỢT CÓ CHU KỲ NGHỈ CHO ÔNG CỤ AN (7 NGÀY UỐNG -> 3 NGÀY NGHỈ)
    console.log('💊 Đang tạo Đơn thuốc tim mạch chu kỳ 7 ngày uống / 3 ngày nghỉ cho Ông Cụ An...');
    await client.query(`DELETE FROM treatment_roadmaps WHERE family_member_id = $1`, [memGrandpa.id]);

    const startRoadmap = new Date();
    startRoadmap.setDate(startRoadmap.getDate() - 10);
    const endRoadmap = new Date();
    endRoadmap.setDate(endRoadmap.getDate() + 20);

    const startStr = startRoadmap.toISOString().split('T')[0];
    const endStr = endRoadmap.toISOString().split('T')[0];

    const rmRes = await client.query(`
      INSERT INTO treatment_roadmaps (
        family_member_id, created_by, title, diagnosis,
        start_date, end_date, cycle_days_on, cycle_days_off, status, notes
      )
      VALUES (
        $1, $2, 'Phác đồ Huyết áp & Dự phòng Tim mạch Cụ An', 'Tăng huyết áp độ 2, Thiếu máu cơ tim mạn tính',
        $3, $4, 7, 3, 'active', 'Uống 7 ngày liên tục -> nghỉ 3 ngày -> lặp lại chu kỳ'
      )
      RETURNING id;
    `, [memGrandpa.id, fatherUser.id, startStr, endStr]);
    const roadmapId = rmRes.rows[0].id;

    // Thuốc 1: Amlodipine 5mg
    await client.query(`
      INSERT INTO treatment_medications (
        roadmap_id, name, dosage, instructions, timing, advance_alert_minutes
      )
      VALUES ($1, 'Amlodipine 5mg (Kháng calci)', '1 viên', 'after_meal', '{"morning": "08:00"}'::jsonb, 15)
    `, [roadmapId]);

    // Thuốc 2: Micardis Plus 40/12.5mg
    await client.query(`
      INSERT INTO treatment_medications (
        roadmap_id, name, dosage, instructions, timing, advance_alert_minutes
      )
      VALUES ($1, 'Micardis Plus 40/12.5mg (Hạ áp kết hợp lợi tiểu)', '1 viên', 'after_meal', '{"morning": "08:00"}'::jsonb, 15)
    `, [roadmapId]);

    // Thuốc 3: Concor 2.5mg
    await client.query(`
      INSERT INTO treatment_medications (
        roadmap_id, name, dosage, instructions, timing, advance_alert_minutes
      )
      VALUES ($1, 'Concor 2.5mg (Ổn định nhịp tim)', '1 viên', 'after_meal', '{"evening": "20:00"}'::jsonb, 15)
    `, [roadmapId]);

    console.log('✅ Đã tạo Phác đồ thuốc tim mạch (7 ngày uống / 3 ngày nghỉ) cho Ông Cụ An!');

    // 6. TỰ ĐỘNG TÍNH TOÁN & CHÈN SỔ TIÊM CHỦNG CHUẨN CHO BÉ BẢO BÔNG (DOB: 2025-04-01, 18 THÁNG TUỔI)
    console.log('💉 Đang tính toán & nạp Sổ tiêm chủng y tế chuẩn theo tháng tuổi cho Bé Bảo Bông...');
    await client.query(`DELETE FROM vaccine_schedules WHERE family_member_id = $1`, [memBaby.id]);

    const dobBaby = new Date('2025-04-01');
    const calcDate = (months) => {
      const d = new Date(dobBaby);
      d.setMonth(d.getMonth() + months);
      return d.toISOString().split('T')[0];
    };

    const babyVaccines = [
      { name: 'Vắc xin Viêm gan B (HepB) sơ sinh', dose: 1, doseName: 'Mũi 1 sơ sinh', age: 'Sơ sinh (24h đầu)', m: 0, dis: 'Viêm gan virus B', st: 'completed', batch: 'HBV2501' },
      { name: 'Vắc xin Lao (BCG)', dose: 1, doseName: 'Mũi 1 duy nhất', age: 'Sơ sinh (< 30 ngày)', m: 0, dis: 'Bệnh lao các thể', st: 'completed', batch: 'BCG9821' },
      { name: 'Vắc xin 6 trong 1 (Infanrix Hexa / Hexaxim)', dose: 1, doseName: 'Mũi 1', age: '2 tháng tuổi', m: 2, dis: 'Bạch hầu, Ho gà, Uốn ván, Bại liệt, Hib, Viêm gan B', st: 'completed', batch: 'HEXA891' },
      { name: 'Vắc xin Phế cầu 13 (Synflorix / Prevenar 13)', dose: 1, doseName: 'Mũi 1', age: '2 tháng tuổi', m: 2, dis: 'Viêm phổi, Viêm màng não do phế cầu', st: 'completed', batch: 'PC1301' },
      { name: 'Vắc xin Rota virus (Rotarix)', dose: 1, doseName: 'Liều uống 1', age: '2 tháng tuổi', m: 2, dis: 'Tiêu chảy cấp do Rota virus', st: 'completed', batch: 'ROTA44' },
      { name: 'Vắc xin 6 trong 1 mũi 2', dose: 2, doseName: 'Mũi 2', age: '3 tháng tuổi', m: 3, dis: 'Bạch hầu, Ho gà, Uốn ván...', st: 'completed', batch: 'HEXA892' },
      { name: 'Vắc xin Rota virus mũi 2', dose: 2, doseName: 'Liều uống 2', age: '3 tháng tuổi', m: 3, dis: 'Tiêu chảy cấp do Rota virus', st: 'completed', batch: 'ROTA45' },
      { name: 'Vắc xin 6 trong 1 mũi 3', dose: 3, doseName: 'Mũi 3', age: '4 tháng tuổi', m: 4, dis: 'Bạch hầu, Ho gà, Uốn ván...', st: 'completed', batch: 'HEXA893' },
      { name: 'Vắc xin Cúm mùa mũi 1 (Vaxigrip Tetra)', dose: 1, doseName: 'Mũi 1', age: '6 tháng tuổi', m: 6, dis: 'Cúm mùa 4 chủng A/B', st: 'completed', batch: 'FLU25A' },
      { name: 'Vắc xin Cúm mùa mũi 2 nhắc lại', dose: 2, doseName: 'Mũi 2', age: '7 tháng tuổi', m: 7, dis: 'Cúm mùa 4 chủng A/B', st: 'completed', batch: 'FLU25B' },
      { name: 'Vắc xin Sởi đơn (MVVac)', dose: 1, doseName: 'Mũi 1', age: '9 tháng tuổi', m: 9, dis: 'Sởi', st: 'completed', batch: 'MV992' },
      { name: 'Vắc xin Sởi - Quai bị - Rubella (MMR II)', dose: 1, doseName: 'Mũi 1', age: '12 tháng tuổi', m: 12, dis: 'Sởi, Quai bị, Rubella', st: 'completed', batch: 'MMR201' },
      { name: 'Vắc xin Thủy đậu (Varilrix / Varicella)', dose: 1, doseName: 'Mũi 1', age: '12 tháng tuổi', m: 12, dis: 'Thủy đậu (Trái rạ)', st: 'completed', batch: 'VAR10' },
      { name: 'Vắc xin Viêm não Nhật Bản (Imojev)', dose: 1, doseName: 'Mũi 1', age: '12 tháng tuổi', m: 12, dis: 'Viêm não Nhật Bản', st: 'completed', batch: 'IMO01' },
      { name: 'Vắc xin 6 trong 1 mũi 4 (Nhắc lại)', dose: 4, doseName: 'Mũi 4 nhắc lại', age: '18 tháng tuổi', m: 18, dis: 'Bạch hầu, Ho gà, Uốn ván...', st: 'upcoming', batch: null },
      { name: 'Vắc xin Viêm não Nhật Bản (Imojev) mũi 2 nhắc', dose: 2, doseName: 'Mũi 2 nhắc', age: '24 tháng tuổi', m: 24, dis: 'Viêm não Nhật Bản', st: 'scheduled', batch: null },
    ];

    for (const v of babyVaccines) {
      const scheduledDate = calcDate(v.m);
      const isDone = v.st === 'completed';
      const administeredDate = isDone ? scheduledDate : null;
      const administeredLocation = isDone ? 'Trung tâm tiêm chủng VNVC' : null;

      await client.query(`
        INSERT INTO vaccine_schedules (
          family_member_id, vaccine_name, disease_prevented, dose_order,
          dose_name, target_age_months, target_age_group, scheduled_date,
          status, administered_date, administered_location, batch_number, notes
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      `, [
        memBaby.id,
        v.name,
        v.dis,
        v.dose,
        v.doseName,
        v.m,
        v.age,
        scheduledDate,
        v.st,
        administeredDate,
        administeredLocation,
        v.batch,
        isDone ? 'Bình thường, không sốt, ăn uống ngoan' : null,
      ]);
    }
    console.log(`✅ Đã nạp thành công ${babyVaccines.length} mũi tiêm chủng chuẩn y tế cho Bé Bảo Bông!`);

    console.log('\n======================================================');
    console.log('🎉 TỔNG KẾT BỘ MOCK DATA 3 THẾ HỆ SẴN SÀNG:');
    console.log('- Nhóm gia đình: Gia Đình 3 Thế Hệ Hạnh Phúc (Mã mời: 3GEN88)');
    console.log('- Tài khoản đăng nhập test:');
    console.log('  1. Bố Cường (Chủ hộ Admin): bo.cuong@familyhealth.vn / 123456');
    console.log('  2. Mẹ Dung (Caregiver): me.dung@familyhealth.vn / 123456');
    console.log('- Thành viên & Dữ liệu lâm sàng:');
    console.log('  + Ông Cụ An (75t, Quan hệ: Ông, Monitored): 60 bản ghi HA/Nhịp tim 30 ngày + Đơn thuốc tim mạch (7 ngày uống/3 ngày nghỉ)');
    console.log('  + Bà Cụ Bình (72t, Quan hệ: Bà, Monitored)');
    console.log('  + Bé Bảo Bông (18 tháng, Quan hệ: Cháu, Monitored): 16 mũi tiêm chủng chuẩn WHO tính theo ngày sinh');
    console.log('======================================================\n');
  } catch (err) {
    console.error('❌ Lỗi khi khởi tạo Mock Data:', err);
  } finally {
    await client.end();
  }
}

seed3Generations();
