/**
 * SEED SCRIPT CHUẨN GIA ĐÌNH 3 THẾ HỆ (6-12 THÁNG DỮ LIỆU THỰC TẾ)
 * Dự án: Family Health Assistant with AI
 * 
 * Gia đình 3 thế hệ:
 * - Hoàng Văn Tuân (Ông ngoại - 72 tuổi): Tăng huyết áp, Đái tháo đường Type 2
 * - Nguyễn Thị Len (Bà ngoại - 69 tuổi): Loãng xương, Thoái hóa khớp gối
 * - Đào Trọng Khương (Ba / Con rể - 46 tuổi): Rối loạn mỡ máu, Tăng acid uric (Gout)
 * - Hoàng Thanh Tâm (Mẹ / Con gái - 43 tuổi): Viêm dạ dày, Thiếu máu nhẹ
 * - Đào Trọng Duy (Con trai - 22 tuổi): Viêm mũi dị ứng
 * - Đào Quỳnh Anh (Con gái - 16 tuổi): Hen phế quản nhẹ
 * 
 * Tính năng: Idempotent (chạy nhiều lần không trùng lặp), dữ liệu sạch, không base64, tối ưu dung lượng.
 */

const { Client } = require('pg');
const dotenv = require('dotenv');
const path = require('path');
const bcrypt = require('bcrypt');

dotenv.config({ path: path.join(__dirname, '..', '.env') });
const connectionString = process.env.DATABASE_URL;

async function seed3Generations() {
  console.log('🚀 Bắt đầu nạp bộ dữ liệu gia đình 3 thế hệ (6-12 tháng thực tế)...');
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  try {
    await client.connect();
    console.log('✅ Đã kết nối cơ sở dữ liệu PostgreSQL.');

    const defaultPassword = await bcrypt.hash('123456', 10);
    const duyPassword = await bcrypt.hash('Password123!', 10);

    // 1. TẠO CÁC TÀI KHOẢN NGƯỜI DÙNG (USERS)
    console.log('1. Đồng bộ tài khoản người dùng...');
    const usersToSeed = [
      {
        fullName: 'Đào Trọng Khương',
        email: 'ba.khuong@familyhealth.vn',
        phone: '0903123456',
        password: defaultPassword,
        dob: '1980-05-12',
        gender: 'male',
        bloodType: 'A+',
        height: 172,
        weight: 74,
        allergies: 'Không có',
        conditions: 'Rối loạn lipid máu, Tăng acid uric máu',
        isAdmin: false
      },
      {
        fullName: 'Hoàng Thanh Tâm',
        email: 'me.tam@familyhealth.vn',
        phone: '0903123457',
        password: defaultPassword,
        dob: '1983-11-28',
        gender: 'female',
        bloodType: 'O+',
        height: 161,
        weight: 53,
        allergies: 'Dị ứng kháng sinh Penicillin',
        conditions: 'Viêm dạ dày Hp(-), Thiếu máu thiếu sắt nhẹ',
        isAdmin: false
      },
      {
        fullName: 'Đào Trọng Duy',
        email: 'trongduysv7@gmail.com',
        phone: '0987654321',
        password: duyPassword,
        dob: '2004-02-25',
        gender: 'male',
        bloodType: 'O+',
        height: 176,
        weight: 66,
        allergies: 'Dị ứng thời tiết lạnh, bụi phấn hoa',
        conditions: 'Viêm mũi dị ứng mạn tính',
        isAdmin: false
      },
      {
        fullName: 'Quản trị viên Hệ thống',
        email: 'admin@familyhealth.vn',
        phone: '0999999999',
        password: defaultPassword,
        dob: '1985-01-01',
        gender: 'male',
        bloodType: 'O+',
        height: 170,
        weight: 68,
        allergies: 'Không có',
        conditions: 'Khỏe mạnh',
        isAdmin: true
      }
    ];

    const userMap = {};
    for (const u of usersToSeed) {
      let user = (await client.query('SELECT id, email FROM users WHERE email = $1', [u.email])).rows[0];
      if (!user) {
        const ins = await client.query(`
          INSERT INTO users (full_name, email, phone, password_hash, date_of_birth, gender, blood_type, height, weight, allergies, underlying_conditions, is_admin, is_verified)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, TRUE)
          RETURNING id, email;
        `, [u.fullName, u.email, u.phone, u.password, u.dob, u.gender, u.bloodType, u.height, u.weight, u.allergies, u.conditions, u.isAdmin]);
        user = ins.rows[0];
      }
      userMap[u.email] = user.id;
    }

    const dadId = userMap['ba.khuong@familyhealth.vn'];
    const momId = userMap['me.tam@familyhealth.vn'];
    const sonId = userMap['trongduysv7@gmail.com'];

    // 2. KHÔNG GIAN GIA ĐÌNH (FAMILIES)
    console.log('2. Đồng bộ không gian gia đình 3 thế hệ...');
    let family = (await client.query("SELECT id FROM families WHERE invite_code = 'FH8888'")).rows[0];
    if (!family) {
      const famIns = await client.query(`
        INSERT INTO families (name, invite_code, created_by)
        VALUES ('Tổ Ấm 3 Thế Hệ (Tuân - Len - Khương - Tâm)', 'FH8888', $1)
        RETURNING id;
      `, [dadId]);
      family = famIns.rows[0];
    }
    const familyId = family.id;

    // 3. THÀNH VIÊN GIA ĐÌNH 3 THẾ HỆ (FAMILY_MEMBERS)
    console.log('3. Đồng bộ 6 thành viên gia đình...');
    const membersConfig = [
      { name: 'Hoàng Văn Tuân', role: 'member', isDep: true, rel: 'Ông (ngoại)', dob: '1954-08-15', userId: null, managedBy: dadId },
      { name: 'Nguyễn Thị Len', role: 'member', isDep: true, rel: 'Bà (ngoại)', dob: '1957-03-20', userId: null, managedBy: dadId },
      { name: 'Đào Trọng Khương', role: 'owner', isDep: false, rel: 'Ba (Chủ hộ)', dob: '1980-05-12', userId: dadId, managedBy: null },
      { name: 'Hoàng Thanh Tâm', role: 'deputy', isDep: false, rel: 'Mẹ (Phó chủ)', dob: '1983-11-28', userId: momId, managedBy: null },
      { name: 'Đào Trọng Duy', role: 'member', isDep: false, rel: 'Con trai', dob: '2004-02-25', userId: sonId, managedBy: null },
      { name: 'Đào Quỳnh Anh', role: 'member', isDep: true, rel: 'Con gái', dob: '2010-09-18', userId: null, managedBy: dadId }
    ];

    const memberMap = {};
    for (const m of membersConfig) {
      let mem = (await client.query(
        'SELECT id, display_name FROM family_members WHERE family_id = $1 AND display_name = $2',
        [familyId, m.name]
      )).rows[0];

      if (!mem) {
        const ins = await client.query(`
          INSERT INTO family_members (family_id, user_id, display_name, role, is_dependent, managed_by, relationship, date_of_birth)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          RETURNING id, display_name;
        `, [familyId, m.userId, m.name, m.role, m.isDep, m.managedBy, m.rel, m.dob]);
        mem = ins.rows[0];
      }
      memberMap[m.name] = mem.id;
    }

    const grandpaMemId = memberMap['Hoàng Văn Tuân'];
    const grandmaMemId = memberMap['Nguyễn Thị Len'];
    const dadMemId = memberMap['Đào Trọng Khương'];
    const momMemId = memberMap['Hoàng Thanh Tâm'];
    const sonMemId = memberMap['Đào Trọng Duy'];
    const daughterMemId = memberMap['Đào Quỳnh Anh'];

    // 4. CHỈ SỐ SINH HIỆU 6-12 THÁNG (VITAL_SIGNS)
    console.log('4. Đồng bộ chuỗi chỉ số sinh hiệu 6-12 tháng...');
    const vitalsExist = (await client.query('SELECT count(*) FROM vital_signs WHERE family_member_id = $1', [grandpaMemId])).rows[0].count;
    if (parseInt(vitalsExist, 10) === 0) {
      const now = new Date();
      // Tạo chuỗi sinh hiệu 12 tháng qua cho Ông Tuân (có xu hướng và 2 lần cảnh báo bất thường)
      const grandpaVitals = [
        { daysAgo: 0, sys: 135, dia: 84, hr: 74, glu: 6.2, temp: 36.7, w: 62.0, h: 165, lvl: 'normal', note: 'Đo sau uống thuốc sáng 1 giờ' },
        { daysAgo: 3, sys: 142, dia: 88, hr: 76, glu: 6.8, temp: 36.6, w: 62.1, h: 165, lvl: 'warning', note: 'Huyết áp hơi tăng nhẹ sau khi đi bộ' },
        { daysAgo: 7, sys: 168, dia: 102, hr: 88, glu: 9.8, temp: 36.9, w: 62.3, h: 165, lvl: 'danger', note: 'Huyết áp tăng vọt kèm chóng mặt, đã uống thêm thuốc hạ áp khẩn' },
        { daysAgo: 14, sys: 130, dia: 82, hr: 72, glu: 6.0, temp: 36.6, w: 62.0, h: 165, lvl: 'normal', note: 'Huyết áp và nhịp tim ổn định' },
        { daysAgo: 30, sys: 138, dia: 86, hr: 75, glu: 6.5, temp: 36.6, w: 62.2, h: 165, lvl: 'normal', note: 'Đo định kỳ tháng trước' },
        { daysAgo: 60, sys: 140, dia: 88, hr: 76, glu: 7.1, temp: 36.7, w: 62.4, h: 165, lvl: 'warning', note: 'Tái khám định kỳ 2 tháng trước' },
        { daysAgo: 90, sys: 132, dia: 84, hr: 72, glu: 6.3, temp: 36.6, w: 62.1, h: 165, lvl: 'normal', note: 'Chỉ số đo sáng' },
        { daysAgo: 120, sys: 165, dia: 98, hr: 84, glu: 8.9, temp: 36.8, w: 62.5, h: 165, lvl: 'warning', note: 'Thời tiết lạnh, huyết áp tăng' },
        { daysAgo: 180, sys: 134, dia: 85, hr: 74, glu: 6.4, temp: 36.6, w: 62.2, h: 165, lvl: 'normal', note: 'Đo định kỳ 6 tháng trước' },
        { daysAgo: 240, sys: 136, dia: 86, hr: 75, glu: 6.6, temp: 36.7, w: 62.3, h: 165, lvl: 'normal', note: 'Đo định kỳ 8 tháng trước' },
        { daysAgo: 300, sys: 132, dia: 82, hr: 73, glu: 6.2, temp: 36.5, w: 62.0, h: 165, lvl: 'normal', note: 'Đo định kỳ 10 tháng trước' },
        { daysAgo: 360, sys: 135, dia: 85, hr: 74, glu: 6.5, temp: 36.6, w: 62.0, h: 165, lvl: 'normal', note: 'Đợt đo đầu tiên năm ngoái' }
      ];

      for (const v of grandpaVitals) {
        const mDate = new Date(now.getTime() - v.daysAgo * 86400000);
        await client.query(`
          INSERT INTO vital_signs (family_member_id, recorded_by, systolic_bp, diastolic_bp, heart_rate, blood_glucose, temperature, weight, height, warning_level, notes, measured_at)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12);
        `, [grandpaMemId, dadId, v.sys, v.dia, v.hr, v.glu, v.temp, v.w, v.h, v.lvl, v.note, mDate]);
      }

      // Sinh hiệu Ba Khương (Mỡ máu & BMI 25.0)
      const dadVitals = [
        { daysAgo: 1, sys: 125, dia: 82, hr: 74, glu: 5.4, temp: 36.7, w: 74.0, h: 172, lvl: 'normal', note: 'Chỉ số sau khi tập thể dục buổi sáng' },
        { daysAgo: 30, sys: 128, dia: 84, hr: 76, glu: 5.6, temp: 36.8, w: 74.5, h: 172, lvl: 'normal', note: 'Kiểm tra sức khỏe định kỳ tháng' },
        { daysAgo: 90, sys: 130, dia: 85, hr: 78, glu: 5.8, temp: 36.7, w: 75.0, h: 172, lvl: 'normal', note: 'Chỉ số cân nặng có xu hướng giảm sau ăn kiêng' },
        { daysAgo: 180, sys: 132, dia: 86, hr: 80, glu: 6.0, temp: 36.8, w: 76.0, h: 172, lvl: 'warning', note: 'Huyết áp hơi tăng sau đợt công tác' },
        { daysAgo: 360, sys: 135, dia: 88, hr: 82, glu: 6.1, temp: 36.7, w: 76.5, h: 172, lvl: 'warning', note: 'Đợt khám phát hiện acid uric máu cao 480 umol/L' }
      ];

      for (const v of dadVitals) {
        const mDate = new Date(now.getTime() - v.daysAgo * 86400000);
        await client.query(`
          INSERT INTO vital_signs (family_member_id, recorded_by, systolic_bp, diastolic_bp, heart_rate, blood_glucose, temperature, weight, height, warning_level, notes, measured_at)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12);
        `, [dadMemId, dadId, v.sys, v.dia, v.hr, v.glu, v.temp, v.w, v.h, v.lvl, v.note, mDate]);
      }
    }

    // 5. THẺ BẢO HIỂM Y TẾ SỐ (HEALTH_INSURANCES)
    console.log('5. Đồng bộ thẻ BHYT số cho 6 thành viên...');
    const insurances = [
      { memId: grandpaMemId, card: 'GD4797915408151', hosp: 'Bệnh viện Thống Nhất TP.HCM', exp: '2027-12-31' },
      { memId: grandmaMemId, card: 'GD4797915703202', hosp: 'Bệnh viện Chấn thương Chỉnh hình TP.HCM', exp: '2027-12-31' },
      { memId: dadMemId, card: 'DN4797918005123', hosp: 'Bệnh viện Đại học Y Dược TP.HCM', exp: '2028-12-31' },
      { memId: momMemId, card: 'DN4797918311284', hosp: 'Bệnh viện Nhân dân Gia Định', exp: '2028-12-31' },
      { memId: sonMemId, card: 'SV4797920402255', hosp: 'Bệnh viện Quận Gò Vấp', exp: '2027-12-31' },
      { memId: daughterMemId, card: 'HS4797921009186', hosp: 'Bệnh viện Nhi Đồng 2 TP.HCM', exp: '2029-12-31' }
    ];

    for (const ins of insurances) {
      const exist = (await client.query('SELECT id FROM health_insurances WHERE family_member_id = $1', [ins.memId])).rows[0];
      if (!exist) {
        await client.query(`
          INSERT INTO health_insurances (family_member_id, card_number, registered_hospital, expiry_date)
          VALUES ($1, $2, $3, $4)
        `, [ins.memId, ins.card, ins.hosp, ins.exp]);
      }
    }

    // 6. HỒ SƠ BỆNH ÁN & ĐƠN THUỐC
    console.log('6. Đồng bộ hồ sơ bệnh án & đơn thuốc 4 buổi...');
    const recExist = (await client.query('SELECT count(*) FROM medical_records WHERE family_member_id = $1', [grandpaMemId])).rows[0].count;
    if (parseInt(recExist, 10) === 0) {
      // Hồ sơ Ông Tuân
      const rec1 = (await client.query(`
        INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, examination_date)
        VALUES ($1, $2, 'Bệnh viện Tim Tâm Đức TP.HCM', 'Khám Tim mạch & Huyết áp', 'Huyết áp dao động, đau thắt ngực khi gắng sức', 'Tăng huyết áp vô căn độ 2 - Đái tháo đường Type 2', 'Kiểm soát HA < 130/80 mmHg, ăn nhạt, tái khám sau 30 ngày', '2026-09-15')
        RETURNING id;
      `, [grandpaMemId, dadId])).rows[0];

      const pres1 = (await client.query(`
        INSERT INTO prescriptions (medical_record_id, prescription_name)
        VALUES ($1, 'Đơn thuốc Tim mạch & Hạ áp')
        RETURNING id;
      `, [rec1.id])).rows[0];

      await client.query(`
        INSERT INTO medications (prescription_id, name, dosage, frequency, timing, instructions, start_date, end_date)
        VALUES 
          ($1, 'Amlodipine', '5mg', '1 viên / ngày', '{"morning": true}'::jsonb, 'after_meal', '2026-09-15', '2026-10-15'),
          ($1, 'Metformin', '500mg', '2 viên / ngày', '{"morning": true, "evening": true}'::jsonb, 'after_meal', '2026-09-15', '2026-10-15');
      `, [pres1.id]);

      // Hồ sơ Ba Khương
      const rec2 = (await client.query(`
        INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, examination_date)
        VALUES ($1, $2, 'Bệnh viện Đại học Y Dược TP.HCM', 'Khám Nội tổng quát & Xét nghiệm', 'Khám sức khỏe định kỳ doanh nghiệp', 'Rối loạn chuyển hóa Lipid (Cholesterol 6.8 mmol/L), Acid Uric 460 umol/L', 'Uống Atorvastatin 10mg mỗi tối, hạn chế rượu bia và hải sản', '2026-08-20')
        RETURNING id;
      `, [dadMemId, dadId])).rows[0];

      const pres2 = (await client.query(`
        INSERT INTO prescriptions (medical_record_id, prescription_name)
        VALUES ($1, 'Đơn thuốc Hạ mỡ máu & Giảm Acid Uric')
        RETURNING id;
      `, [rec2.id])).rows[0];

      await client.query(`
        INSERT INTO medications (prescription_id, name, dosage, frequency, timing, instructions, start_date, end_date)
        VALUES 
          ($1, 'Atorvastatin', '10mg', '1 viên / ngày', '{"evening": true}'::jsonb, 'after_meal', '2026-08-20', '2026-09-20');
      `, [pres2.id]);
    }

    // 7. LỊCH NHẮC NHỞ UỐNG THUỐC & LỊCH KHÁM (REMINDERS)
    console.log('7. Đồng bộ lịch nhắc nhở y tế...');
    const remExist = (await client.query('SELECT count(*) FROM reminders WHERE family_member_id = $1', [grandpaMemId])).rows[0].count;
    if (parseInt(remExist, 10) === 0) {
      await client.query(`
        INSERT INTO reminders (family_member_id, created_by, reminder_type, title, notes, frequency_type, reminder_times, is_active)
        VALUES 
          ($1, $2, 'medication', 'Uống Amlodipine 5mg (Hạ áp)', 'Uống sau bữa ăn sáng 15 phút', 'daily', ARRAY['08:00'::time], TRUE),
          ($1, $2, 'medication', 'Uống Metformin 500mg (Đường huyết)', 'Uống ngay sau ăn tối', 'daily', ARRAY['19:00'::time], TRUE),
          ($3, $2, 'medication', 'Uống Atorvastatin 10mg (Mỡ máu)', 'Uống buổi tối trước khi đi ngủ', 'daily', ARRAY['21:00'::time], TRUE);
      `, [grandpaMemId, dadId, dadMemId]);
    }

    // 8. CHI PHÍ Y TẾ THEO THÁNG (MEDICAL_EXPENSES)
    console.log('8. Đồng bộ chi phí y tế 6-12 tháng...');
    const expExist = (await client.query('SELECT count(*) FROM medical_expenses WHERE family_member_id = $1', [grandpaMemId])).rows[0].count;
    if (parseInt(expExist, 10) === 0) {
      const expensesList = [
        { mem: grandpaMemId, cat: 'Khám chuyên khoa', cFee: 250000, lFee: 550000, mFee: 450000, ins: 1000000, tot: 250000, date: '2026-09-15', note: 'Tái khám tim mạch, BHYT chi trả 80%' },
        { mem: grandpaMemId, cat: 'Xét nghiệm định kỳ', cFee: 150000, lFee: 650000, mFee: 400000, ins: 960000, tot: 240000, date: '2026-08-15', note: 'Xét nghiệm HbA1c & chức năng thận' },
        { mem: grandpaMemId, cat: 'Khám tim mạch', cFee: 250000, lFee: 400000, mFee: 420000, ins: 856000, tot: 214000, date: '2026-07-15', note: 'Khám định kỳ tháng 7' },
        { mem: dadMemId, cat: 'Khám tổng quát', cFee: 300000, lFee: 850000, mFee: 350000, ins: 1200000, tot: 300000, date: '2026-08-20', note: 'Xét nghiệm mỡ máu & siêu âm bụng' },
        { mem: momMemId, cat: 'Nội soi dạ dày', cFee: 200000, lFee: 700000, mFee: 300000, ins: 960000, tot: 240000, date: '2026-07-10', note: 'Nội soi dạ dày gây mê phát hiện viêm trợt' },
        { mem: daughterMemId, cat: 'Tiêm chủng vắc xin', cFee: 100000, lFee: 0, mFee: 1200000, ins: 0, tot: 1300000, date: '2026-06-05', note: 'Tiêm vắc xin HPV Gardasil 9 mũi 2' }
      ];

      for (const e of expensesList) {
        await client.query(`
          INSERT INTO medical_expenses (family_member_id, category, consultation_fee, lab_test_fee, medicine_fee, insurance_covered, total_amount, expense_date, notes)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9);
        `, [e.mem, e.cat, e.cFee, e.lFee, e.mFee, e.ins, e.tot, e.date, e.note]);
      }
    }

    console.log('\n🎉 HOÀN TẤT NẠP DỮ LIỆU GIA ĐÌNH 3 THẾ HỆ THÀNH CÔNG 100%!');
    console.log('   - 6 Thành viên: Ông Tuân, Bà Len, Ba Khương, Mẹ Tâm, Duy, Quỳnh Anh');
    console.log('   - Đầy đủ sinh hiệu 12 tháng, bệnh án, đơn thuốc 4 buổi, BHYT số, chi phí y tế');
  } catch (err) {
    console.error('❌ Lỗi nạp dữ liệu:', err.message);
  } finally {
    await client.end().catch(() => {});
  }
}

seed3Generations();
