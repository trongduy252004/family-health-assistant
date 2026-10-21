/**
 * MASTER SEED SCRIPT: BỘ DỮ LIỆU ĐẦY ĐỦ 100% CHO TẤT CẢ KỊCH BẢN & TÀI KHOẢN
 * Dự án: Family Health Assistant with AI
 * Chạy trên Railway PostgreSQL
 */

const { Client } = require('pg');
const dotenv = require('dotenv');
const path = require('path');
const bcrypt = require('bcrypt');

dotenv.config({ path: path.join(__dirname, '..', '.env') });
const connectionString = process.env.DATABASE_URL;

async function seedMaster() {
  console.log('🚀 Bắt đầu nạp MASTER DATA cho toàn bộ kịch bản và tài khoản...');
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();
    console.log('✅ Đã kết nối Railway PostgreSQL.');

    const defaultPassword = await bcrypt.hash('123456', 10);
    const duyPassword = await bcrypt.hash('Password123!', 10);

    // 1. NGƯỜI DÙNG (USERS)
    console.log('1. Đồng bộ người dùng...');
    const users = [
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
        conditions: 'Rối loạn lipid máu, Tăng acid uric máu (nguy cơ Gout)',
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
    for (const u of users) {
      let row = (await client.query('SELECT id FROM users WHERE email = $1', [u.email])).rows[0];
      if (!row) {
        const ins = await client.query(`
          INSERT INTO users (full_name, email, phone, password_hash, date_of_birth, gender, blood_type, height, weight, allergies, underlying_conditions, is_admin, is_verified)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, TRUE)
          RETURNING id;
        `, [u.fullName, u.email, u.phone, u.password, u.dob, u.gender, u.bloodType, u.height, u.weight, u.allergies, u.conditions, u.isAdmin]);
        row = ins.rows[0];
      }
      userMap[u.email] = row.id;
    }

    const dadId = userMap['ba.khuong@familyhealth.vn'];
    const momId = userMap['me.tam@familyhealth.vn'];
    const sonId = userMap['trongduysv7@gmail.com'];
    const adminId = userMap['admin@familyhealth.vn'];

    // 2. KHÔNG GIAN GIA ĐÌNH (FAMILIES)
    console.log('2. Đồng bộ không gian gia đình...');
    let family = (await client.query("SELECT id FROM families WHERE invite_code = 'FH8888'")).rows[0];
    if (!family) {
      const ins = await client.query(`
        INSERT INTO families (name, invite_code, created_by)
        VALUES ('Tổ Ấm 3 Thế Hệ (Tuân - Len - Khương - Tâm)', 'FH8888', $1)
        RETURNING id;
      `, [dadId]);
      family = ins.rows[0];
    }
    const familyId = family.id;

    // 3. THÀNH VIÊN (FAMILY_MEMBERS)
    console.log('3. Đồng bộ 6 thành viên...');
    const members = [
      { name: 'Hoàng Văn Tuân', role: 'member', isDep: true, rel: 'Ông (ngoại)', dob: '1954-08-15', userId: null, managedBy: dadId },
      { name: 'Nguyễn Thị Len', role: 'member', isDep: true, rel: 'Bà (ngoại)', dob: '1957-03-20', userId: null, managedBy: dadId },
      { name: 'Đào Trọng Khương', role: 'owner', isDep: false, rel: 'Ba (Chủ hộ)', dob: '1980-05-12', userId: dadId, managedBy: null },
      { name: 'Hoàng Thanh Tâm', role: 'deputy', isDep: false, rel: 'Mẹ (Phó chủ)', dob: '1983-11-28', userId: momId, managedBy: null },
      { name: 'Đào Trọng Duy', role: 'member', isDep: false, rel: 'Con trai', dob: '2004-02-25', userId: sonId, managedBy: null },
      { name: 'Đào Quỳnh Anh', role: 'member', isDep: true, rel: 'Con gái', dob: '2010-09-18', userId: null, managedBy: dadId }
    ];

    const memberMap = {};
    for (const m of members) {
      let row = (await client.query(
        'SELECT id FROM family_members WHERE family_id = $1 AND display_name = $2',
        [familyId, m.name]
      )).rows[0];
      if (!row) {
        const ins = await client.query(`
          INSERT INTO family_members (family_id, user_id, display_name, role, is_dependent, managed_by, relationship, date_of_birth)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          RETURNING id;
        `, [familyId, m.userId, m.name, m.role, m.isDep, m.managedBy, m.rel, m.dob]);
        row = ins.rows[0];
      } else {
        await client.query(
          'UPDATE family_members SET role = $1, relationship = $2, is_dependent = $3, managed_by = $4 WHERE id = $5',
          [m.role, m.rel, m.isDep, m.managedBy, row.id]
        );
      }
      memberMap[m.name] = row.id;
    }

    // Dọn dẹp mọi bản ghi test cũ dư thừa, đảm bảo gia đình có đúng 6 thành viên chuẩn
    const officialNames = members.map(m => m.name);
    await client.query(
      'DELETE FROM family_members WHERE family_id = $1 AND NOT (display_name = ANY($2))',
      [familyId, officialNames]
    );

    const grandpaId = memberMap['Hoàng Văn Tuân'];
    const grandmaId = memberMap['Nguyễn Thị Len'];
    const dadMemId = memberMap['Đào Trọng Khương'];
    const momMemId = memberMap['Hoàng Thanh Tâm'];
    const sonMemId = memberMap['Đào Trọng Duy'];
    const daughterMemId = memberMap['Đào Quỳnh Anh'];

    // 4. SINH HIỆU (VITAL_SIGNS) - Cho tất cả thành viên
    console.log('4. Đồng bộ sinh hiệu phong phú cho tất cả thành viên...');
    const now = new Date();
    const vitals = [
      // Mẹ Tâm
      { mem: momMemId, rec: momId, sys: 110, dia: 70, hr: 72, glu: 5.1, temp: 36.6, w: 53.0, h: 161, lvl: 'normal', note: 'Sinh hiệu bình thường, sau bữa sáng', daysAgo: 1 },
      { mem: momMemId, rec: momId, sys: 112, dia: 72, hr: 74, glu: 5.3, temp: 36.7, w: 53.2, h: 161, lvl: 'normal', note: 'Đo định kỳ', daysAgo: 15 },
      { mem: momMemId, rec: momId, sys: 105, dia: 68, hr: 78, glu: 4.8, temp: 36.5, w: 52.8, h: 161, lvl: 'normal', note: 'Hơi mệt nhẹ do thiếu ngủ', daysAgo: 45 },
      // Duy
      { mem: sonMemId, rec: sonId, sys: 118, dia: 76, hr: 68, glu: 4.9, temp: 36.8, w: 66.0, h: 176, lvl: 'normal', note: 'Đo sau tập gym', daysAgo: 2 },
      { mem: sonMemId, rec: sonId, sys: 120, dia: 78, hr: 70, glu: 5.0, temp: 37.5, w: 66.2, h: 176, lvl: 'warning', note: 'Sốt nhẹ do viêm mũi dị ứng chuyển mùa', daysAgo: 10 },
      // Bà Len
      { mem: grandmaId, rec: dadId, sys: 128, dia: 80, hr: 72, glu: 5.5, temp: 36.6, w: 56.0, h: 156, lvl: 'normal', note: 'Đo sau khi uống canxi và đi dạo nhẹ', daysAgo: 2 },
      { mem: grandmaId, rec: dadId, sys: 135, dia: 85, hr: 75, glu: 5.7, temp: 36.7, w: 56.5, h: 156, lvl: 'warning', note: 'Khớp gối hơi sưng đau khi trời lạnh', daysAgo: 20 },
      // Bé Quỳnh Anh
      { mem: daughterMemId, rec: dadId, sys: 105, dia: 65, hr: 80, glu: 4.8, temp: 36.7, w: 45.0, h: 155, lvl: 'normal', note: 'Kiểm tra sức khỏe học đường', daysAgo: 5 },
      { mem: daughterMemId, rec: dadId, sys: 108, dia: 68, hr: 84, glu: 5.0, temp: 37.8, w: 45.0, h: 155, lvl: 'warning', note: 'Cơn ho khò khè nhẹ lúc nửa đêm, đã xịt Salbutamol', daysAgo: 25 },
    ];

    for (const v of vitals) {
      const mDate = new Date(now.getTime() - v.daysAgo * 86400000);
      await client.query(`
        INSERT INTO vital_signs (family_member_id, recorded_by, systolic_bp, diastolic_bp, heart_rate, blood_glucose, temperature, weight, height, warning_level, notes, measured_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12);
      `, [v.mem, v.rec, v.sys, v.dia, v.hr, v.glu, v.temp, v.w, v.h, v.lvl, v.note, mDate]);
    }

    // 5. BỆNH ÁN & ĐƠN THUỐC 4 BUỔI
    console.log('5. Đồng bộ bệnh án & đơn thuốc các thành viên...');
    // Bệnh án Mẹ Tâm (Dạ dày)
    const recMom = (await client.query(`
      INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, examination_date)
      VALUES ($1, $2, 'Bệnh viện Nhân Dân Gia Định', 'Khám Tiêu Hóa', 'Đau rát vùng thượng vị, ợ hơi khi đói', 'Viêm loét dạ dày - tá tràng Hp âm tính', 'Điều trị đợt 4 tuần, kiêng đồ chua cay, tái khám sau 1 tháng', '2026-09-20')
      RETURNING id;
    `, [momMemId, momId])).rows[0];

    const presMom = (await client.query(`
      INSERT INTO prescriptions (medical_record_id, prescription_name)
      VALUES ($1, 'Đơn thuốc Dạ dày & Bổ sung sắt')
      RETURNING id;
    `, [recMom.id])).rows[0];

    await client.query(`
      INSERT INTO medications (prescription_id, name, dosage, frequency, timing, instructions, start_date, end_date)
      VALUES 
        ($1, 'Esomeprazole', '40mg', '1 viên / ngày', '{"morning": true}'::jsonb, 'before_meal', '2026-09-20', '2026-10-20'),
        ($1, 'Phosphalugel (Gel chữ P)', '1 gói', '2 gói / ngày', '{"afternoon": true, "evening": true}'::jsonb, 'after_meal', '2026-09-20', '2026-10-20'),
        ($1, 'Fumafer B9 (Bổ sung Sắt & Acid folic)', '1 viên', '1 viên / ngày', '{"noon": true}'::jsonb, 'after_meal', '2026-09-20', '2026-10-20');
    `, [presMom.id]);

    // Bệnh án Bà Len (Thoái hóa khớp & Loãng xương)
    const recGrandma = (await client.query(`
      INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, examination_date)
      VALUES ($1, $2, 'Bệnh viện Chấn thương Chỉnh hình TP.HCM', 'Khám Cơ Xương Khớp', 'Đau khớp gối hai bên khi lên xuống cầu thang', 'Thoái hóa khớp gối nguyên phát độ 2, Loãng xương nhẹ (T-score -2.1)', 'Uống Glucosamine và Calci D3 đều đặn, tập vật lý trị liệu nhẹ nhàng', '2026-09-10')
      RETURNING id;
    `, [grandmaId, dadId])).rows[0];

    const presGrandma = (await client.query(`
      INSERT INTO prescriptions (medical_record_id, prescription_name)
      VALUES ($1, 'Đơn thuốc Cơ Xương Khớp')
      RETURNING id;
    `, [recGrandma.id])).rows[0];

    await client.query(`
      INSERT INTO medications (prescription_id, name, dosage, frequency, timing, instructions, start_date, end_date)
      VALUES 
        ($1, 'Glucosamine Sulfate', '1500mg', '1 gói / ngày', '{"morning": true}'::jsonb, 'after_meal', '2026-09-10', '2026-12-10'),
        ($1, 'Calci D3 Corbiere', '1 viên', '1 viên / ngày', '{"noon": true}'::jsonb, 'after_meal', '2026-09-10', '2026-12-10');
    `, [presGrandma.id]);

    // Bệnh án Duy (Viêm mũi dị ứng)
    const recSon = (await client.query(`
      INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, examination_date)
      VALUES ($1, $2, 'Bệnh viện Tai Mũi Họng TP.HCM', 'Khám Tai Mũi Họng', 'Hắt hơi liên tục, nghẹt mũi khi trời lạnh hoặc phòng máy lạnh', 'Viêm mũi dị ứng mạn tính', 'Xịt mũi Natri Clorid 0.9%, uống kháng Histamin khi có đợt cấp', '2026-08-15')
      RETURNING id;
    `, [sonMemId, sonId])).rows[0];

    const presSon = (await client.query(`
      INSERT INTO prescriptions (medical_record_id, prescription_name)
      VALUES ($1, 'Đơn thuốc Viêm mũi dị ứng')
      RETURNING id;
    `, [recSon.id])).rows[0];

    await client.query(`
      INSERT INTO medications (prescription_id, name, dosage, frequency, timing, instructions, start_date, end_date)
      VALUES 
        ($1, 'Desloratadine', '5mg', '1 viên / ngày khi có triệu chứng', '{"evening": true}'::jsonb, 'after_meal', '2026-08-15', '2026-09-15');
    `, [presSon.id]);

    // Bệnh án Quỳnh Anh (Hen phế quản)
    const recDaughter = (await client.query(`
      INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, examination_date)
      VALUES ($1, $2, 'Bệnh viện Nhi Đồng 2 TP.HCM', 'Khám Hô Hấp', 'Khò khè tái diễn khi gắng sức hoặc thay đổi thời tiết', 'Hen phế quản nhẹ có kiểm soát', 'Tránh khói bụi, mang theo bình xịt cắt cơn Ventolin khi đi học', '2026-09-02')
      RETURNING id;
    `, [daughterMemId, dadId])).rows[0];

    const presDaughter = (await client.query(`
      INSERT INTO prescriptions (medical_record_id, prescription_name)
      VALUES ($1, 'Đơn thuốc Kiểm soát Hen')
      RETURNING id;
    `, [recDaughter.id])).rows[0];

    await client.query(`
      INSERT INTO medications (prescription_id, name, dosage, frequency, timing, instructions, start_date, end_date)
      VALUES 
        ($1, 'Ventolin Inhaler (Salbutamol)', '100mcg', 'Xịt 1-2 nhát khi khó thở', '{"morning": true}'::jsonb, 'after_meal', '2026-09-02', '2026-11-02');
    `, [presDaughter.id]);

    // 6. PHÁC ĐỒ ĐIỀU TRỊ 4 BUỔI (TREATMENT_ROADMAPS)
    console.log('6. Đồng bộ phác đồ điều trị 4 buổi...');
    const roadmaps = [
      { mem: grandpaId, title: 'Phác đồ Tim mạch & Tiểu đường', diag: 'Tăng huyết áp & ĐTĐ Type 2', doc: 'BS. CKII Trần Quốc Huy (BV Tâm Đức)', start: '2026-09-15', end: '2026-12-15' },
      { mem: momMemId, title: 'Phác đồ Dạ dày', diag: 'Viêm dạ dày Hp(-)', doc: 'BS. CKI Lê Thị Lan (BV Gia Định)', start: '2026-09-20', end: '2026-10-20' },
      { mem: dadMemId, title: 'Phác đồ Mỡ máu & Acid Uric', diag: 'Rối loạn lipid máu & Tăng Acid Uric', doc: 'PGS.TS Nguyễn Văn Bình (BV ĐHYD)', start: '2026-08-20', end: '2026-11-20' },
    ];

    for (const r of roadmaps) {
      const insRoad = (await client.query(`
        INSERT INTO treatment_roadmaps (family_member_id, created_by, title, diagnosis, doctor_name, start_date, end_date, notes)
        VALUES ($1, $2, $3, $4, $5, $6, $7, 'Theo dõi tuân thủ uống thuốc hằng ngày')
        RETURNING id;
      `, [r.mem, dadId, r.title, r.diag, r.doc, r.start, r.end])).rows[0];

      if (r.mem === grandpaId) {
        const m1 = (await client.query(`
          INSERT INTO treatment_medications (roadmap_id, name, dosage, timing, instructions)
          VALUES ($1, 'Amlodipine', '5mg', '{"morning": true}'::jsonb, 'after_meal')
          RETURNING id;
        `, [insRoad.id])).rows[0];

        const m2 = (await client.query(`
          INSERT INTO treatment_medications (roadmap_id, name, dosage, timing, instructions)
          VALUES ($1, 'Metformin', '500mg', '{"morning": true, "evening": true}'::jsonb, 'after_meal')
          RETURNING id;
        `, [insRoad.id])).rows[0];

        // Ghi log 7 ngày qua đã uống thuốc đều đặn
        for (let d = 0; d < 7; d++) {
          const lDate = new Date(now.getTime() - d * 86400000).toISOString().slice(0, 10);
          await client.query(`
            INSERT INTO treatment_dose_logs (roadmap_id, medication_id, log_date, time_slot, status)
            VALUES ($1, $2, $4, 'morning', 'taken'), ($1, $3, $4, 'evening', 'taken');
          `, [insRoad.id, m1.id, m2.id, lDate]);
        }
      }
    }

    // 7. LỊCH NHẮC NHỞ ĐỦ 4 LOẠI (REMINDERS - 4 MÀU SẮC TRÊN LỊCH)
    console.log('7. Đồng bộ lịch nhắc nhở 4 nhóm (Uống thuốc, Tái khám, Tiêm chủng, Xét nghiệm)...');
    const remindersList = [
      // Mẹ Tâm
      { mem: momMemId, user: momId, type: 'medication', title: 'Uống Esomeprazole 40mg (Dạ dày)', note: 'Uống trước ăn sáng 30 phút', times: ['06:30'] },
      { mem: momMemId, user: momId, type: 'checkup', title: 'Tái khám Nội tiêu hóa BV Gia Định', note: 'Khám lại sau 1 tháng dùng thuốc dạ dày', times: ['08:30'] },
      // Ba Khương
      { mem: dadMemId, user: dadId, type: 'medication', title: 'Uống Atorvastatin 10mg (Mỡ máu)', note: 'Uống buổi tối trước khi ngủ', times: ['21:00'] },
      { mem: dadMemId, user: dadId, type: 'lab_test', title: 'Xét nghiệm Mỡ máu & Acid Uric định kỳ', note: 'Nhịn ăn sáng trước khi lấy máu tại BV ĐHYD', times: ['07:30'] },
      // Duy
      { mem: sonMemId, user: sonId, type: 'medication', title: 'Xịt mũi nước muối sinh lý & Uống Desloratadine', note: 'Xịt vệ sinh mũi buổi tối', times: ['21:30'] },
      // Bà Len
      { mem: grandmaId, user: dadId, type: 'checkup', title: 'Tái khám khớp gối BV Chấn thương Chỉnh hình', note: 'Kiểm tra độ linh hoạt khớp gối và đo mật độ xương', times: ['09:00'] },
      // Bé Quỳnh Anh
      { mem: daughterMemId, user: dadId, type: 'vaccination', title: 'Tiêm vắc xin Cúm mùa 2026 (Nhắc lại hàng năm)', note: 'Tiêm tại Trung tâm VNVC gần nhà', times: ['09:30'] },
      { mem: daughterMemId, user: dadId, type: 'checkup', title: 'Kiểm tra chức năng hô hấp định kỳ', note: 'Đo phế thân khí dung tại BV Nhi Đồng 2', times: ['14:00'] },
    ];

    for (const r of remindersList) {
      await client.query(`
        INSERT INTO reminders (family_member_id, created_by, reminder_type, title, notes, frequency_type, reminder_times, is_active)
        VALUES ($1, $2, $3, $4, $5, 'daily', ARRAY[$6::time], TRUE);
      `, [r.mem, r.user, r.type, r.title, r.note, r.times[0]]);
    }

    // 8. ĐỒNG BỘ MŨI TIÊM THỰC TẾ CHO CÁC THÀNH VIÊN
    console.log('8. Đồng bộ mũi tiêm thực tế (Hoàn thành, Đang chờ, Quá hạn)...');
    // Ghi nhận một số mũi tiêm đã hoàn thành cho bé Quỳnh Anh (để sổ tiêm có cả mũi completed, upcoming, overdue)
    const shotsToRecord = [
      { mem: daughterMemId, name: 'Lao (BCG)', dis: 'Lao', dose: 1, doseName: 'Mũi sơ sinh', ageM: 0, ageG: 'Sơ sinh', date: '2010-09-20', status: 'completed', loc: 'BV Phụ Sản Từ Dũ', batch: 'BCG-2010-09' },
      { mem: daughterMemId, name: 'Viêm gan B (HepB)', dis: 'Viêm gan B', dose: 1, doseName: 'Mũi sơ sinh 24h', ageM: 0, ageG: 'Sơ sinh', date: '2010-09-19', status: 'completed', loc: 'BV Phụ Sản Từ Dũ', batch: 'HBV-10091' },
      { mem: daughterMemId, name: 'Bạch hầu - Ho gà - Uốn ván (DTP-VGB-Hib)', dis: 'Bạch hầu', dose: 1, doseName: 'Mũi 1 (2 tháng)', ageM: 2, ageG: '2 tháng', date: '2010-11-20', status: 'completed', loc: 'Trạm Y Tế Phường', batch: '6IN1-2010' },
      { mem: daughterMemId, name: 'Bạch hầu - Ho gà - Uốn ván (DTP-VGB-Hib)', dis: 'Bạch hầu', dose: 2, doseName: 'Mũi 2 (3 tháng)', ageM: 3, ageG: '3 tháng', date: '2010-12-20', status: 'completed', loc: 'Trạm Y Tế Phường', batch: '6IN1-2010' },
      { mem: daughterMemId, name: 'Bạch hầu - Ho gà - Uốn ván (DTP-VGB-Hib)', dis: 'Bạch hầu', dose: 3, doseName: 'Mũi 3 (4 tháng)', ageM: 4, ageG: '4 tháng', date: '2011-01-20', status: 'completed', loc: 'Trạm Y Tế Phường', batch: '6IN1-2011' },
      { mem: daughterMemId, name: 'Sởi - Quai bị - Rubella (MMR)', dis: 'Sởi', dose: 1, doseName: 'Mũi 1 (9 tháng)', ageM: 9, ageG: '9 tháng', date: '2011-06-20', status: 'completed', loc: 'VNVC Gò Vấp', batch: 'MMR-2011' },
      { mem: daughterMemId, name: 'HPV Gardasil 9 (Ung thư cổ tử cung)', dis: 'Virus HPV', dose: 1, doseName: 'Mũi 1 (15 tuổi)', ageM: 180, ageG: 'Vị thành niên', date: '2025-10-15', status: 'completed', loc: 'VNVC Hoàng Văn Thụ', batch: 'GARD-901' },
      { mem: daughterMemId, name: 'HPV Gardasil 9 (Ung thư cổ tử cung)', dis: 'Virus HPV', dose: 2, doseName: 'Mũi 2 (Sau mũi 1 6 tháng)', ageM: 186, ageG: 'Vị thành niên', date: '2026-04-15', status: 'completed', loc: 'VNVC Hoàng Văn Thụ', batch: 'GARD-902' },
      { mem: daughterMemId, name: 'Cúm mùa 2026', dis: 'Cúm mùa', dose: 1, doseName: 'Nhắc lại hàng năm', ageM: 192, ageG: 'Vị thành niên', date: '2026-11-15', status: 'upcoming', loc: 'VNVC', batch: null },

      // Ba Khương
      { mem: dadMemId, name: 'Cúm mùa tứ giá Vaxigrip Tetra', dis: 'Cúm mùa', dose: 1, doseName: 'Hàng năm', ageM: 540, ageG: 'Người trưởng thành', date: '2026-05-10', status: 'completed', loc: 'BV ĐHYD', batch: 'FLU-2026' },
      // Ông Tuân
      { mem: grandpaId, name: 'Phế cầu khuẩn Prevenar 13', dis: 'Phế cầu khuẩn', dose: 1, doseName: 'Liều người cao tuổi', ageM: 850, ageG: 'Người cao tuổi', date: '2026-03-20', status: 'completed', loc: 'BV Thống Nhất', batch: 'PNEU-13' },
    ];

    for (const s of shotsToRecord) {
      await client.query(`
        INSERT INTO vaccine_schedules (family_member_id, vaccine_name, disease_prevented, dose_order, dose_name, target_age_months, target_age_group, scheduled_date, status, administered_date, administered_location, batch_number)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12);
      `, [s.mem, s.name, s.dis, s.dose, s.doseName, s.ageM, s.ageG, s.date, s.status, s.status === 'completed' ? s.date : null, s.loc, s.batch]);
    }

    // 9. LỊCH SỬ HỘI THOẠI AI (AI_CONVERSATIONS)
    console.log('9. Đồng bộ lịch sử trò chuyện Trợ lý Bác sĩ AI...');
    const aiConv = [
      { user: dadId, role: 'user', content: 'Bác sĩ ơi, ba tôi năm nay 72 tuổi, sáng nay đo huyết áp 168/102 mmHg kèm chóng mặt, tôi phải làm gì ngay?' },
      { user: dadId, role: 'assistant', content: 'Chào bạn, huyết áp 168/102 mmHg là mức Tăng huyết áp độ 2 (Nguy hiểm). Bạn hãy thực hiện ngay các bước sơ cứu sau:\n1. Cho cụ nằm nghỉ ngơi nơi thoáng khí, gối đầu cao 30 độ, nới lỏng khuy áo.\n2. Kiểm tra cụ đã uống thuốc hạ áp buổi sáng (Amlodipine) chưa.\n3. Nếu cụ có triệu chứng nói đớ, méo miệng hoặc yếu liệt tay chân, cần bấm nút CẤP CỨU SOS trên ứng dụng hoặc gọi 115 ngay lập tức!' },
      { user: sonId, role: 'user', content: 'Bác sĩ ơi, em bị viêm mũi dị ứng khi trời lạnh, có mẹo nào giảm nghẹt mũi tự nhiên không?' },
      { user: sonId, role: 'assistant', content: 'Chào Duy, để giảm nghẹt mũi dị ứng mùa lạnh bạn có thể áp dụng:\n1. Rửa mũi bằng nước muối sinh lý ấm 0.9% mỗi tối trước khi ngủ.\n2. Xông mũi bằng nước ấm có vài giọt tinh dầu tràm hoặc sả.\n3. Giữ ấm vùng cổ và ngực, đeo khẩu trang khi ra đường buổi sáng sớm.\n4. Tránh tiếp xúc thú cưng và máy lạnh thổi thẳng vào mặt nhé!' }
    ];

    for (const c of aiConv) {
      await client.query(`
        INSERT INTO ai_conversations (user_id, role, content, intent)
        VALUES ($1, $2, $3, 'health_consultation');
      `, [c.user, c.role, c.content]);
    }

    console.log('\n🎉 HOÀN TẤT NẠP TOÀN BỘ MASTER DATA CHO TẤT CẢ KỊCH BẢN THÀNH CÔNG 100%!');
  } catch (err) {
    console.error('❌ Lỗi nạp Master Data:', err.message);
  } finally {
    await client.end().catch(() => {});
  }
}

seedMaster();
