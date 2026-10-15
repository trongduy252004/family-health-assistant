const { Client } = require('pg');
const dotenv = require('dotenv');
const path = require('path');
const bcrypt = require('bcrypt');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const connectionString = process.env.DATABASE_URL;

async function seedCloudDataset() {
  console.log('🚀 Bắt đầu nạp bộ dữ liệu lớn chuẩn thực tế vào Neon Cloud PostgreSQL...');
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  try {
    await client.connect();
    console.log('✅ Đã kết nối tới Neon Cloud PostgreSQL thành công.');

    // 1. Tạo hoặc lấy tài khoản Bố Cường & Mẹ Dung
    const saltRounds = 10;
    const defaultPassword = await bcrypt.hash('123456', saltRounds);

    let dadUser = (await client.query("SELECT id, email FROM users WHERE email = 'bo.cuong@familyhealth.vn'")).rows[0];
    if (!dadUser) {
      const res = await client.query(`
        INSERT INTO users (full_name, email, phone, password_hash, date_of_birth, gender, blood_type, height, weight, allergies, underlying_conditions, is_verified)
        VALUES ('Nguyễn Văn Cường', 'bo.cuong@familyhealth.vn', '0912345678', $1, '1981-05-10', 'male', 'O+', 172, 68, 'Không có', 'Sức khỏe tốt', TRUE)
        RETURNING id, email;
      `, [defaultPassword]);
      dadUser = res.rows[0];
      console.log('  + Tạo User Chủ hộ: Nguyễn Văn Cường (bo.cuong@familyhealth.vn / 123456)');
    }

    let momUser = (await client.query("SELECT id, email FROM users WHERE email = 'me.dung@familyhealth.vn'")).rows[0];
    if (!momUser) {
      const res = await client.query(`
        INSERT INTO users (full_name, email, phone, password_hash, date_of_birth, gender, blood_type, height, weight, allergies, underlying_conditions, is_verified)
        VALUES ('Lê Thị Dung', 'me.dung@familyhealth.vn', '0912345679', $1, '1984-11-25', 'female', 'A+', 160, 52, 'Dị ứng hải sản nhẹ', 'Huyết áp thấp nhẹ', TRUE)
        RETURNING id, email;
      `, [defaultPassword]);
      momUser = res.rows[0];
      console.log('  + Tạo User Phó chủ hộ: Lê Thị Dung (me.dung@familyhealth.vn / 123456)');
    }

    // 2. Không gian Gia Đình
    let family = (await client.query("SELECT id, invite_code FROM families WHERE invite_code = 'FH8888'")).rows[0];
    if (!family) {
      const famRes = await client.query(`
        INSERT INTO families (name, invite_code, created_by)
        VALUES ('Gia Đình Kiểu Mẫu 3 Thế Hệ', 'FH8888', $1)
        RETURNING id, invite_code;
      `, [dadUser.id]);
      family = famRes.rows[0];
      console.log('  + Tạo Gia Đình Kiểu Mẫu 3 Thế Hệ (Mã mời: FH8888)');
    }

    // 3. Khởi tạo / Đồng bộ 6 Thành viên Gia Đình (3 Thế hệ)
    const membersConfig = [
      { name: 'Nguyễn Văn Cường', role: 'owner', isDep: false, rel: 'Bố', userId: dadUser.id },
      { name: 'Lê Thị Dung', role: 'co_host', isDep: false, rel: 'Mẹ', userId: momUser.id },
      { name: 'Cụ Nguyễn Văn An', role: 'member', isDep: true, rel: 'Ông', userId: null },
      { name: 'Cụ Trần Thị Mai', role: 'member', isDep: true, rel: 'Bà', userId: null },
      { name: 'Nguyễn Văn Hùng', role: 'member', isDep: true, rel: 'Con', userId: null },
      { name: 'Bé Nguyễn Bảo Bông', role: 'member', isDep: true, rel: 'Cháu', userId: null },
    ];

    const memberMap = {};

    for (const m of membersConfig) {
      let existing = (await client.query(
        "SELECT id, display_name FROM family_members WHERE family_id = $1 AND display_name = $2",
        [family.id, m.name]
      )).rows[0];

      if (!existing) {
        const ins = await client.query(`
          INSERT INTO family_members (family_id, user_id, display_name, role, is_dependent, managed_by, relationship)
          VALUES ($1, $2, $3, $4, $5, $6, $7)
          RETURNING id, display_name;
        `, [family.id, m.userId, m.name, m.role, m.isDep, dadUser.id, m.rel]);
        existing = ins.rows[0];
        console.log(`  + Tạo Thành viên: ${m.name} (${m.rel} - ${m.role})`);
      }
      memberMap[m.name] = existing.id;
    }

    const grandpaId = memberMap['Cụ Nguyễn Văn An'];
    const grandmaId = memberMap['Cụ Trần Thị Mai'];
    const dadId = memberMap['Nguyễn Văn Cường'];
    const momId = memberMap['Lê Thị Dung'];
    const babyId = memberMap['Bé Nguyễn Bảo Bông'];

    // 4. Sinh hiệu chuẩn thực tế (Vitals) theo chuỗi thời gian
    console.log('📊 Đang nạp dữ liệu sinh hiệu thực tế 30 ngày qua...');
    const now = new Date();

    const vitalsData = [
      // Ông An: Tăng huyết áp, dao động huyết áp sáng chiều
      { mId: grandpaId, sys: 148, dia: 92, hr: 78, glu: 5.6, temp: 36.8, w: 61, h: 165, lvl: 'warning', note: 'Huyết áp sáng trước khi uống Amlodipine', daysAgo: 0 },
      { mId: grandpaId, sys: 128, dia: 82, hr: 72, glu: 5.4, temp: 36.7, w: 61, h: 165, lvl: 'normal', note: 'Huyết áp chiều sau uống thuốc 6 tiếng ổn định', daysAgo: 1 },
      { mId: grandpaId, sys: 152, dia: 95, hr: 84, glu: 5.8, temp: 37.0, w: 61.2, h: 165, lvl: 'warning', note: 'Sáng nay thời tiết lạnh, huyết áp tăng nhẹ', daysAgo: 2 },
      { mId: grandpaId, sys: 130, dia: 84, hr: 74, glu: 5.5, temp: 36.6, w: 61, h: 165, lvl: 'normal', note: 'Duy trì chế độ ăn nhạt', daysAgo: 3 },
      { mId: grandpaId, sys: 125, dia: 80, hr: 70, glu: 5.3, temp: 36.6, w: 61, h: 165, lvl: 'normal', note: 'Chỉ số đo sau khi tập dưỡng sinh', daysAgo: 5 },
      { mId: grandpaId, sys: 162, dia: 98, hr: 88, glu: 5.9, temp: 36.8, w: 61.5, h: 165, lvl: 'danger', note: 'Huyết áp vọt cao kèm nhức đầu vùng gáy', daysAgo: 7 },
      { mId: grandpaId, sys: 126, dia: 82, hr: 72, glu: 5.2, temp: 36.5, w: 61, h: 165, lvl: 'normal', note: 'Huyết áp ổn định lại', daysAgo: 10 },
      { mId: grandpaId, sys: 132, dia: 85, hr: 75, glu: 5.5, temp: 36.6, w: 61, h: 165, lvl: 'normal', note: 'Đo định kỳ', daysAgo: 14 },
      { mId: grandpaId, sys: 128, dia: 82, hr: 71, glu: 5.3, temp: 36.5, w: 61, h: 165, lvl: 'normal', note: 'Chỉ số bình thường', daysAgo: 20 },

      // Bà Mai: Đái tháo đường Type 2
      { mId: grandmaId, sys: 122, dia: 78, hr: 76, glu: 6.4, temp: 36.6, w: 54, h: 154, lvl: 'normal', note: 'Đường huyết đói sáng 6.4 mmol/L', daysAgo: 0 },
      { mId: grandmaId, sys: 124, dia: 80, hr: 78, glu: 8.8, temp: 36.7, w: 54, h: 154, lvl: 'warning', note: 'Đường huyết sau ăn trưa 2 giờ', daysAgo: 1 },
      { mId: grandmaId, sys: 120, dia: 76, hr: 74, glu: 6.1, temp: 36.5, w: 54, h: 154, lvl: 'normal', note: 'Đường huyết đói kiểm soát tốt', daysAgo: 3 },
      { mId: grandmaId, sys: 125, dia: 82, hr: 75, glu: 9.4, temp: 36.6, w: 54.2, h: 154, lvl: 'warning', note: 'Sau bữa tiệc gia đình, đường huyết tăng', daysAgo: 6 },
      { mId: grandmaId, sys: 118, dia: 75, hr: 72, glu: 5.9, temp: 36.5, w: 54, h: 154, lvl: 'normal', note: 'Chỉ số đo buổi sáng', daysAgo: 12 },

      // Bố Cường & Mẹ Dung: Người trẻ khỏe
      { mId: dadId, sys: 118, dia: 76, hr: 68, glu: 5.1, temp: 36.7, w: 68, h: 172, lvl: 'normal', note: 'Chỉ số thể lực tốt sau chạy bộ', daysAgo: 1 },
      { mId: dadId, sys: 120, dia: 78, hr: 70, glu: 5.2, temp: 36.8, w: 68, h: 172, lvl: 'normal', note: 'Đo sức khỏe định kỳ', daysAgo: 8 },
      { mId: momId, sys: 110, dia: 70, hr: 72, glu: 4.8, temp: 36.6, w: 52, h: 160, lvl: 'normal', note: 'Chỉ số bình thường', daysAgo: 2 },

      // Bé Bông: Trẻ nhỏ theo dõi nhiệt độ
      { mId: babyId, sys: 95, dia: 60, hr: 105, glu: null, temp: 38.2, w: 10.5, h: 82, lvl: 'warning', note: 'Sốt nhẹ sau mũi tiêm vắc xin phế cầu', daysAgo: 4 },
      { mId: babyId, sys: 92, dia: 58, hr: 98, glu: null, temp: 36.8, w: 10.5, h: 82, lvl: 'normal', note: 'Bé đã hết sốt, ăn ngủ ngoan', daysAgo: 3 },
    ];

    for (const v of vitalsData) {
      const mDate = new Date(now.getTime() - v.daysAgo * 86400000);
      await client.query(`
        INSERT INTO vital_signs (family_member_id, recorded_by, systolic_bp, diastolic_bp, heart_rate, blood_glucose, temperature, weight, height, warning_level, notes, measured_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12);
      `, [v.mId, dadUser.id, v.sys, v.dia, v.hr, v.glu, v.temp, v.w, v.h, v.lvl, v.note, mDate]);
    }
    console.log(`  + Đã nạp ${vitalsData.length} bản ghi sinh hiệu chuẩn vào Cloud.`);

    // 5. Phác đồ điều trị thuốc (Treatment Roadmaps & Medications)
    console.log('💊 Đang nạp phác đồ điều trị chuyên khoa...');
    let roadmap1 = (await client.query("SELECT id FROM treatment_roadmaps WHERE title = 'Phác đồ Điều trị Tăng huyết áp vô căn (Chu kỳ 30 ngày)'")).rows[0];
    if (!roadmap1) {
      const rRes = await client.query(`
        INSERT INTO treatment_roadmaps (family_member_id, created_by, title, diagnosis, start_date, end_date, cycle_days_on, cycle_days_off, status, notes)
        VALUES ($1, $2, 'Phác đồ Điều trị Tăng huyết áp vô căn (Chu kỳ 30 ngày)', 'Tăng huyết áp độ 2 theo phân độ Hội Tim Mạch Việt Nam', '2026-10-01', '2026-10-31', 30, 0, 'active', 'BS Đặng Quốc Tuấn - Bệnh viện Tim Tâm Đức kê đơn. Uống đều đặn mỗi sáng.')
        RETURNING id;
      `, [grandpaId, dadUser.id]);
      roadmap1 = rRes.rows[0];

      await client.query(`
        INSERT INTO treatment_medications (roadmap_id, name, dosage, timing, instructions, advance_alert_minutes)
        VALUES 
          ($1, 'Amlodipine Besylate', '5mg', '{"morning": true}'::jsonb, 'after_meal', 15),
          ($1, 'Losartan Potassium', '50mg', '{"morning": true}'::jsonb, 'after_meal', 15);
      `, [roadmap1.id]);
      console.log('  + Tạo Phác đồ Tăng huyết áp cho Ông An (Amlodipine 5mg + Losartan 50mg)');
    }

    let roadmap2 = (await client.query("SELECT id FROM treatment_roadmaps WHERE title = 'Phác đồ Kiểm soát Đường huyết & Chuyển hóa'")).rows[0];
    if (!roadmap2) {
      const rRes2 = await client.query(`
        INSERT INTO treatment_roadmaps (family_member_id, created_by, title, diagnosis, start_date, end_date, cycle_days_on, cycle_days_off, status, notes)
        VALUES ($1, $2, 'Phác đồ Kiểm soát Đường huyết & Chuyển hóa', 'Đái tháo đường Type 2 - HbA1c mục tiêu < 7.0%', '2026-09-15', '2026-11-15', 60, 0, 'active', 'Khoa Nội Tiết - Bệnh viện Chợ Rẫy. Uống ngay sau ăn.')
        RETURNING id;
      `, [grandmaId, dadUser.id]);
      roadmap2 = rRes2.rows[0];

      await client.query(`
        INSERT INTO treatment_medications (roadmap_id, name, dosage, timing, instructions, advance_alert_minutes)
        VALUES 
          ($1, 'Metformin Hydrochloride (Glucophage)', '500mg', '{"morning": true, "evening": true}'::jsonb, 'after_meal', 15),
          ($1, 'Gliclazide MR', '30mg', '{"morning": true}'::jsonb, 'before_meal', 15);
      `, [roadmap2.id]);
      console.log('  + Tạo Phác đồ Đái tháo đường cho Bà Mai (Metformin 500mg + Gliclazide 30mg)');
    }

    // 6. Lịch Tiêm Chủng Chuẩn Y Tế (Vaccine Schedules)
    console.log('💉 Đang nạp Sổ Tiêm Chủng Quốc Gia chuẩn Bộ Y Tế cho Bé Bông...');
    const vaccineList = [
      { name: 'Vắc xin Lao (BCG)', dis: 'Lao phổi sơ sinh', dose: 1, dName: 'Mũi sơ sinh', date: '2025-04-02', status: 'completed', loc: 'Bệnh viện Từ Dũ', batch: 'BCG25-091' },
      { name: 'Vắc xin Viêm gan B sơ sinh', dis: 'Viêm gan virus B', dose: 1, dName: 'Mũi 24h đầu', date: '2025-04-02', status: 'completed', loc: 'Bệnh viện Từ Dũ', batch: 'HEPB25-102' },
      { name: 'Vắc xin 6 trong 1 (Hexaxim)', dis: 'Bạch hầu, Ho gà, Uốn ván, Bại liệt, Hib, Viêm gan B', dose: 1, dName: 'Mũi 1 (2 tháng tuổi)', date: '2025-06-05', status: 'completed', loc: 'Trung tâm VNVC Hoàng Văn Thụ', batch: 'HEXA25-881' },
      { name: 'Vắc xin 6 trong 1 (Hexaxim)', dis: 'Bạch hầu, Ho gà, Uốn ván, Bại liệt, Hib, Viêm gan B', dose: 2, dName: 'Mũi 2 (3 tháng tuổi)', date: '2025-07-06', status: 'completed', loc: 'Trung tâm VNVC Hoàng Văn Thụ', batch: 'HEXA25-912' },
      { name: 'Vắc xin 6 trong 1 (Hexaxim)', dis: 'Bạch hầu, Ho gà, Uốn ván, Bại liệt, Hib, Viêm gan B', dose: 3, dName: 'Mũi 3 (4 tháng tuổi)', date: '2025-08-08', status: 'completed', loc: 'Trung tâm VNVC Hoàng Văn Thụ', batch: 'HEXA25-998' },
      { name: 'Vắc xin Phế cầu 10 (Synflorix)', dis: 'Viêm phổi, Viêm tai giữa, Viêm màng não do phế cầu', dose: 1, dName: 'Mũi 1 (2 tháng tuổi)', date: '2025-06-15', status: 'completed', loc: 'Trung tâm VNVC Hoàng Văn Thụ', batch: 'SYN25-410' },
      { name: 'Vắc xin Phế cầu 10 (Synflorix)', dis: 'Viêm phổi, Viêm tai giữa, Viêm màng não do phế cầu', dose: 2, dName: 'Mũi 2 (4 tháng tuổi)', date: '2025-08-20', status: 'completed', loc: 'Trung tâm VNVC Hoàng Văn Thụ', batch: 'SYN25-502' },
      { name: 'Vắc xin Sởi - Quai bị - Rubella (MMR II)', dis: 'Sởi, Quai bị, Rubella', dose: 1, dName: 'Mũi 1 (18 tháng tuổi)', date: '2026-10-25', status: 'upcoming', loc: 'Trung tâm Tiêm chủng VNVC', batch: null },
      { name: 'Vắc xin Thủy đậu (Varilrix)', dis: 'Thủy đậu', dose: 1, dName: 'Mũi 1 (24 tháng tuổi)', date: '2027-04-10', status: 'upcoming', loc: 'Trung tâm Tiêm chủng VNVC', batch: null },
    ];

    for (const v of vaccineList) {
      const exists = (await client.query(
        "SELECT id FROM vaccine_schedules WHERE family_member_id = $1 AND vaccine_name = $2 AND dose_order = $3",
        [babyId, v.name, v.dose]
      )).rows[0];

      if (!exists) {
        await client.query(`
          INSERT INTO vaccine_schedules (family_member_id, vaccine_name, disease_prevented, dose_order, dose_name, scheduled_date, status, administered_date, administered_location, batch_number, notes)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'Theo dõi phản ứng sau tiêm 30 phút tại cơ sở y tế.');
        `, [babyId, v.name, v.dis, v.dose, v.dName, v.date, v.status, v.status === 'completed' ? v.date : null, v.loc, v.batch]);
      }
    }
    console.log(`  + Đã nạp ${vaccineList.length} mũi tiêm chủng chuẩn vào Sổ tiêm của Bé Bông.`);

    // 7. Bảo Hiểm Y Tế (Health Insurances)
    console.log('💳 Đang nạp dữ liệu Thẻ Bảo Hiểm Y Tế chuẩn BHXH Việt Nam...');
    const insurances = [
      { mId: grandpaId, cardNo: 'HT2797931829910', hosp: 'Bệnh viện Tim Tâm Đức (TP.HCM)', exp: '2028-12-31' },
      { mId: grandmaId, cardNo: 'HT2797931829911', hosp: 'Bệnh viện Chợ Rẫy (TP.HCM)', exp: '2028-12-31' },
      { mId: dadId, cardNo: 'DN4797931829912', hosp: 'Bệnh viện Thống Nhất (TP.HCM)', exp: '2027-12-31' },
      { mId: momId, cardNo: 'DN4797931829913', hosp: 'Bệnh viện Đại học Y Dược TP.HCM', exp: '2027-12-31' },
      { mId: babyId, cardNo: 'TE1797931829915', hosp: 'Bệnh viện Nhi Đồng 1', exp: '2031-04-01' },
    ];

    for (const ins of insurances) {
      const exists = (await client.query("SELECT id FROM health_insurances WHERE card_number = $1", [ins.cardNo])).rows[0];
      if (!exists) {
        await client.query(`
          INSERT INTO health_insurances (family_member_id, card_number, registered_hospital, expiry_date, card_image_url)
          VALUES ($1, $2, $3, $4, 'https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?w=800');
        `, [ins.mId, ins.cardNo, ins.hosp, ins.exp]);
      }
    }
    console.log(`  + Đã nạp 5 thẻ BHYT có mã định danh số hóa.`);

    // 8. Hồ Sơ Bệnh Án & Chi Phí Y Tế
    console.log('📋 Đang nạp Hồ sơ bệnh án và Chi phí y tế...');
    const records = [
      {
        mId: grandpaId,
        fac: 'Bệnh viện Tim Tâm Đức',
        type: 'Khám chuyên khoa Tim Mạch',
        reason: 'Tức ngực nhẹ, huyết áp dao động thất thường về đêm',
        diag: 'Tăng huyết áp vô căn độ 2 - Rối loạn lipid máu nhẹ',
        doc: 'Huyết áp kiểm soát tốt với phác đồ hiện tại. Tiếp tục Amlodipine 5mg và Losartan 50mg. Tái khám sau 1 tháng.',
        date: '2026-10-01',
        cost: { exam: 250000, lab: 650000, med: 480000, ins: 1104000, total: 276000 },
      },
      {
        mId: grandmaId,
        fac: 'Bệnh viện Chợ Rẫy TP.HCM',
        type: 'Khám Nội tiết & Chuyển hóa',
        reason: 'Tái khám định kỳ Đái tháo đường & xét nghiệm HbA1c',
        diag: 'Đái tháo đường Type 2 - HbA1c 6.8% (Đạt mục tiêu kiểm soát)',
        doc: 'Duy trì chế độ ăn và Metformin 500mg. Tiếp tục tập luyện thể dục 30 phút mỗi ngày.',
        date: '2026-09-20',
        cost: { exam: 200000, lab: 550000, med: 350000, ins: 880000, total: 220000 },
      },
      {
        mId: babyId,
        fac: 'Bệnh viện Nhi Đồng 1',
        type: 'Khám Nhi khoa tổng quát',
        reason: 'Khám định kỳ 18 tháng tuổi và đánh giá phát triển vận động',
        diag: 'Trẻ phát triển thể chất và tinh thần tốt theo lứa tuổi',
        doc: 'Bổ sung Vitamin D3 và canxi theo hướng dẫn. Tiêm nhắc sởi vào tuần tới.',
        date: '2026-10-10',
        cost: { exam: 150000, lab: 0, med: 120000, ins: 270000, total: 0 },
      },
    ];

    for (const r of records) {
      const recIns = await client.query(`
        INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, document_image_url, examination_date)
        VALUES ($1, $2, $3, $4, $5, $6, $7, 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=800', $8)
        RETURNING id;
      `, [r.mId, dadUser.id, r.fac, r.type, r.reason, r.diag, r.doc, r.date]);

      const recId = recIns.rows[0].id;

      await client.query(`
        INSERT INTO medical_expenses (medical_record_id, family_member_id, category, consultation_fee, lab_test_fee, medicine_fee, insurance_covered, total_amount, expense_date, notes)
        VALUES ($1, $2, 'Khám chữa bệnh chuyên khoa', $3, $4, $5, $6, $7, $8, 'BHYT chi trả 80% đúng tuyến theo quy định BHXH Việt Nam.');
      `, [recId, r.mId, r.cost.exam, r.cost.lab, r.cost.med, r.cost.ins, r.cost.total, r.date]);
    }
    console.log(`  + Đã nạp các đợt khám bệnh và chi phí y tế có khấu trừ BHYT.`);

    // 9. Lịch Nhắc Nhở Y Tế (Reminders)
    console.log('⏰ Đang nạp Lịch nhắc nhở y tế định kỳ...');
    const reminders = [
      { mId: grandpaId, type: 'medication', title: 'Uống thuốc Amlodipine 5mg & Losartan 50mg', notes: 'Uống sau bữa ăn sáng 15 phút cùng 1 ly nước ấm.', times: ['08:00'] },
      { mId: grandmaId, type: 'medication', title: 'Uống Metformin 500mg sau bữa tối', notes: 'Uống ngay sau ăn để tránh cồn ruột.', times: ['19:00'] },
      { mId: grandpaId, type: 'measurement', title: 'Đo huyết áp & nhịp tim buổi sáng', notes: 'Nghỉ ngơi 5 phút trước khi bấm máy đo.', times: ['07:30'] },
      { mId: babyId, type: 'vaccination', title: 'Tiêm vắc xin Sởi - Quai bị - Rubella (MMR)', notes: 'Đưa bé đến VNVC Hoàng Văn Thụ đúng hẹn 09:00 sáng.', times: ['09:00'] },
      { mId: grandpaId, type: 'appointment', title: 'Tái khám Tim Mạch tại Bệnh viện Tim Tâm Đức', notes: 'Mang theo đơn thuốc cũ và sổ BHYT.', times: ['08:30'] },
    ];

    for (const rem of reminders) {
      await client.query(`
        INSERT INTO reminders (family_member_id, created_by, reminder_type, title, notes, frequency_type, reminder_times, is_active)
        VALUES ($1, $2, $3, $4, $5, 'daily', $6, TRUE);
      `, [rem.mId, dadUser.id, rem.type, rem.title, rem.notes, rem.times]);
    }
    console.log(`  + Đã nạp 5 lịch nhắc nhở y tế định kỳ.`);

    console.log('\n🎉 NẠP BỘ DỮ LIỆU LỚN CHUẨN THỰC TẾ LÊN NEON CLOUD THÀNH CÔNG RỰC RỠ!');
    console.log('========================================================================');
    console.log('TÀI KHOẢN ĐĂNG NHẬP CHÍNH THỨC:');
    console.log('1. Chủ hộ: bo.cuong@familyhealth.vn | Mật khẩu: 123456');
    console.log('2. Người chăm sóc: me.dung@familyhealth.vn | Mật khẩu: 123456');
    console.log('MÃ MỜI GIA ĐÌNH: FH8888');
    console.log('========================================================================');

  } catch (err) {
    console.error('❌ Lỗi khi nạp dữ liệu lên Cloud:', err);
  } finally {
    await client.end();
  }
}

seedCloudDataset();
