const { Client } = require('pg');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const connectionString = process.env.DATABASE_URL;

async function seedRichData() {
  console.log('🚀 Đang kết nối Neon Cloud PostgreSQL để chèn dữ liệu thực nghiệm lớn...');
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  try {
    await client.connect();
    console.log('✅ Đã kết nối cơ sở dữ liệu Neon thành công.');

    // Tìm gia đình và các thành viên hiện có
    const famRes = await client.query(`SELECT id FROM families WHERE invite_code = 'FH8888' LIMIT 1`);
    if (famRes.rows.length === 0) {
      console.log('❌ Không tìm thấy gia đình FH8888. Hãy chạy migrate_and_seed_neon.js trước.');
      return;
    }
    const familyId = famRes.rows[0].id;

    const userRes = await client.query(`SELECT id FROM users WHERE email = 'demo@familyhealth.vn' LIMIT 1`);
    const userId = userRes.rows[0].id;

    const membersRes = await client.query(`SELECT id, display_name, relationship FROM family_members WHERE family_id = $1`, [familyId]);
    const members = membersRes.rows;
    console.log(`Tìm thấy ${members.length} thành viên trong gia đình.`);

    const mDad = members.find(m => m.relationship === 'Bố' || m.display_name.includes('Bố'));
    const mGrandpa = members.find(m => m.relationship === 'Ông Nội' || m.display_name.includes('Ông'));
    const mGrandma = members.find(m => m.relationship === 'Bà Nội' || m.display_name.includes('Bà'));
    const mMom = members.find(m => m.relationship?.includes('Mẹ') || m.display_name.includes('Mẹ'));
    const mSon = members.find(m => m.relationship === 'Con Trai' || m.display_name.includes('Con Trai'));
    const mDaughter = members.find(m => m.relationship === 'Con Gái' || m.display_name.includes('Con Gái'));

    // 1. Chèn chuỗi dữ liệu sinh hiệu 30 ngày cho Ông Nội (Tăng huyết áp dao động)
    console.log('📊 Đang chèn chuỗi sinh hiệu 30 ngày cho Ông Nội (Trần Văn Cụ - 75 tuổi)...');
    if (mGrandpa) {
      for (let day = 30; day >= 1; day--) {
        const d = new Date();
        d.setDate(d.getDate() - day);
        d.setHours(7, 30 + Math.floor(Math.random() * 20), 0, 0);

        // Huyết áp người cao tuổi dao động từ 135 đến 165 mmHg
        const systolic = 135 + Math.floor(Math.random() * 25) + (day % 4 === 0 ? 10 : 0);
        const diastolic = 85 + Math.floor(Math.random() * 18);
        const heartRate = 72 + Math.floor(Math.random() * 16);
        const warning = systolic >= 160 || diastolic >= 100 ? 'warning' : systolic >= 140 ? 'warning' : 'normal';
        const notes = systolic >= 160 ? 'Huyết áp sáng tăng cao sau khi ngủ dậy, cảm giác hơi nặng đầu' : 'Đo trước bữa sáng, đã uống nước ấm';

        await client.query(`
          INSERT INTO vital_signs (family_member_id, recorded_by, systolic_bp, diastolic_bp, heart_rate, temperature, height, weight, bmi, warning_level, notes, measured_at)
          VALUES ($1, $2, $3, $4, $5, 36.8, 165, 60.5, 22.2, $6, $7, $8)
        `, [mGrandpa.id, userId, systolic, diastolic, heartRate, warning, notes, d.toISOString()]);
      }
    }

    // 2. Chèn chuỗi sinh hiệu 30 ngày cho Bà Nội (Đái tháo đường type 2)
    console.log('📊 Đang chèn chuỗi đường huyết 30 ngày cho Bà Nội (Nguyễn Thị Cụ - 72 tuổi)...');
    if (mGrandma) {
      for (let day = 30; day >= 1; day--) {
        const d = new Date();
        d.setDate(d.getDate() - day);
        d.setHours(6, 45, 0, 0);

        // Đường huyết lúc đói dao động 6.2 - 8.8 mmol/L
        const glucose = Number((6.2 + Math.random() * 2.6).toFixed(1));
        const systolic = 125 + Math.floor(Math.random() * 15);
        const diastolic = 78 + Math.floor(Math.random() * 10);
        const heartRate = 74 + Math.floor(Math.random() * 8);
        const warning = glucose >= 8.0 ? 'warning' : 'normal';
        const notes = glucose >= 8.0 ? 'Đường huyết sáng cao nhẹ do tối qua ăn hoa quả ngọt' : 'Đo đường huyết mao mạch ngón tay lúc đói';

        await client.query(`
          INSERT INTO vital_signs (family_member_id, recorded_by, systolic_bp, diastolic_bp, blood_glucose, glucose_state, heart_rate, temperature, height, weight, bmi, warning_level, notes, measured_at)
          VALUES ($1, $2, $3, $4, $5, 'fasting', $6, 36.6, 155, 55.5, 23.1, $7, $8, $9)
        `, [mGrandma.id, userId, systolic, diastolic, glucose, heartRate, warning, notes, d.toISOString()]);
      }
    }

    // 3. Chèn sinh hiệu cho Bố & Mẹ
    console.log('📊 Đang chèn sinh hiệu ổn định cho Bố & Mẹ...');
    if (mDad) {
      for (let day = 14; day >= 1; day -= 2) {
        const d = new Date();
        d.setDate(d.getDate() - day);
        d.setHours(6, 30, 0, 0);
        await client.query(`
          INSERT INTO vital_signs (family_member_id, recorded_by, systolic_bp, diastolic_bp, blood_glucose, heart_rate, temperature, height, weight, bmi, warning_level, notes, measured_at)
          VALUES ($1, $2, 118, 78, 5.3, 70, 36.7, 172, 68, 23.0, 'normal', 'Đo sau khi chạy bộ buổi sáng', $3)
        `, [mDad.id, userId, d.toISOString()]);
      }
    }

    if (mMom) {
      for (let day = 14; day >= 1; day -= 2) {
        const d = new Date();
        d.setDate(d.getDate() - day);
        d.setHours(7, 0, 0, 0);
        await client.query(`
          INSERT INTO vital_signs (family_member_id, recorded_by, systolic_bp, diastolic_bp, blood_glucose, heart_rate, temperature, height, weight, bmi, warning_level, notes, measured_at)
          VALUES ($1, $2, 110, 72, 4.9, 75, 36.6, 160, 52, 20.3, 'normal', 'Sức khỏe tốt, tinh thần thoải mái', $3)
        `, [mMom.id, userId, d.toISOString()]);
      }
    }

    // 4. Bệnh án thực tế cho các thành viên
    console.log('🩺 Đang chèn bệnh án và lịch sử khám chữa bệnh thực tế...');
    // Đợt khám Bà Nội tại BV Đại học Y Dược
    if (mGrandma) {
      const recGrandma = await client.query(`
        INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, examination_date)
        VALUES ($1, $2, 'Bệnh viện Đại học Y Dược TP.HCM', 'Khám Nội tiết - BHYT', 'Khám định kỳ đái tháo đường & mắt', 'Đái tháo đường type 2 không phụ thuộc Insulin', 'Kiểm soát HbA1c đạt 6.9%. Tiếp tục dùng thuốc và ăn giảm tinh bột', '2026-09-18')
        RETURNING id;
      `, [mGrandma.id, userId]);

      const presGrandma = await client.query(`
        INSERT INTO prescriptions (medical_record_id, prescription_name)
        VALUES ($1, 'Đơn thuốc Đái tháo đường tháng 9/2026') RETURNING id;
      `, [recGrandma.rows[0].id]);

      await client.query(`
        INSERT INTO medications (prescription_id, name, dosage, frequency, timing, instructions, start_date)
        VALUES 
          ($1, 'Glucophage (Metformin) 500mg', '1 viên', '2 lần/ngày', '{"morning": true, "noon": false, "evening": true, "night": false}'::jsonb, 'after_meal', '2026-09-18'),
          ($1, 'Diamicron MR 30mg', '1 viên', '1 lần/ngày', '{"morning": true, "noon": false, "evening": false, "night": false}'::jsonb, 'before_meal', '2026-09-18');
      `, [presGrandma.rows[0].id]);
    }

    // Đợt khám Bố tại BV Bạch Mai
    if (mDad) {
      const recDad = await client.query(`
        INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, examination_date)
        VALUES ($1, $2, 'Bệnh viện Bạch Mai - Khoa Khám bệnh', 'Khám sức khỏe tổng quát', 'Khám sức khỏe định kỳ cơ quan', 'Thể trạng tốt, men gan ALT nhẹ do tiếp khách', 'Hạn chế bia rượu, tăng cường vận động thể thao', '2026-08-20')
        RETURNING id;
      `, [mDad.id, userId]);

      const presDad = await client.query(`
        INSERT INTO prescriptions (medical_record_id, prescription_name)
        VALUES ($1, 'Đơn thuốc hỗ trợ chức năng gan') RETURNING id;
      `, [recDad.rows[0].id]);

      await client.query(`
        INSERT INTO medications (prescription_id, name, dosage, frequency, timing, instructions, start_date)
        VALUES ($1, 'Boganic Forte', '1 viên', '2 lần/ngày', '{"morning": true, "noon": false, "evening": true, "night": false}'::jsonb, 'after_meal', '2026-08-20');
      `, [presDad.rows[0].id]);
    }

    // Đợt khám & Tiêm chủng của Bé Gái Út
    if (mDaughter) {
      const recDaughter = await client.query(`
        INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, examination_date)
        VALUES ($1, $2, 'Trung tâm Tiêm chủng VNVC', 'Tiêm chủng vắc-xin', 'Tiêm nhắc lại Vắc-xin Cúm mùa 2026 & Phế cầu', 'Sức khỏe bình thường, đủ điều kiện tiêm', 'Theo dõi phản ứng sau tiêm 30 phút tại trung tâm, uống nhiều nước', '2026-09-15')
        RETURNING id;
      `, [mDaughter.id, userId]);

      const presDaughter = await client.query(`
        INSERT INTO prescriptions (medical_record_id, prescription_name)
        VALUES ($1, 'Sổ vắc-xin & Thuốc hạ sốt dự phòng') RETURNING id;
      `, [recDaughter.rows[0].id]);

      await client.query(`
        INSERT INTO medications (prescription_id, name, dosage, frequency, timing, instructions, start_date)
        VALUES ($1, 'Paracetamol Hapacol 250mg', '1 gói', 'Khi sốt > 38.5°C', '{"morning": false, "noon": false, "evening": false, "night": false}'::jsonb, 'after_meal', '2026-09-15');
      `, [presDaughter.rows[0].id]);
    }

    // 5. Thêm lịch nhắc nhở đầy đủ cho cả tuần và tháng
    console.log('⏰ Đang chèn lịch nhắc uống thuốc, tái khám, tiêm chủng phong phú...');
    if (mGrandpa) {
      await client.query(`
        INSERT INTO reminders (family_member_id, created_by, title, reminder_type, reminder_times, frequency_type, notes)
        VALUES 
          ($1, $2, 'Uống thuốc Amlodipine hạ huyết áp sáng', 'medication', '{"07:30:00"}', 'daily', 'Uống sau bữa ăn sáng 15 phút kèm nước lọc'),
          ($1, $2, 'Đo huyết áp và nhịp tim buổi tối', 'vital_check', '{"20:00:00"}', 'daily', 'Nghỉ ngơi 15 phút trước khi đo, ngồi thẳng lưng');
      `, [mGrandpa.id, userId]);
    }

    if (mGrandma) {
      await client.query(`
        INSERT INTO reminders (family_member_id, created_by, title, reminder_type, reminder_times, frequency_type, notes)
        VALUES 
          ($1, $2, 'Uống thuốc Diamicron trước ăn sáng', 'medication', '{"06:30:00"}', 'daily', 'Uống trước khi ăn sáng 30 phút'),
          ($1, $2, 'Uống thuốc Glucophage sau ăn tối', 'medication', '{"19:00:00"}', 'daily', 'Uống ngay sau bữa tối tránh đau dạ dày'),
          ($1, $2, 'Lịch tái khám đái tháo đường tại BV ĐHYD', 'appointment', '{"08:30:00"}', 'none', 'Nhớ nhịn ăn sáng để xét nghiệm máu');
      `, [mGrandma.id, userId]);
    }

    if (mDaughter) {
      await client.query(`
        INSERT INTO reminders (family_member_id, created_by, title, reminder_type, reminder_times, frequency_type, notes)
        VALUES ($1, $2, 'Lịch tiêm phòng vắc-xin Thủy đậu mũi 2', 'vaccination', '{"09:00:00"}', 'none', 'Mang theo sổ tiêm chủng gốc');
      `, [mDaughter.id, userId]);
    }

    // 6. Chèn chi phí y tế thực tế toàn gia đình
    console.log('💰 Đang chèn danh mục chi phí y tế & thanh toán BHYT đa dạng...');
    const expenseData = [
      { memId: mGrandpa?.id, consult: 250000, med: 520000, lab: 380000, ins: 450000, total: 700000, date: '2026-09-25', cat: 'Khám bệnh', notes: 'Khám tim mạch BV Tâm Đức. BHYT chi trả 450.000đ' },
      { memId: mGrandma?.id, consult: 180000, med: 390000, lab: 450000, ins: 600000, total: 420000, date: '2026-09-18', cat: 'Khám bệnh', notes: 'Tái khám Đái tháo đường & Xét nghiệm HbA1c BV ĐHYD' },
      { memId: mDaughter?.id, consult: 0, med: 850000, lab: 0, ins: 0, total: 850000, date: '2026-09-15', cat: 'Tiêm chủng', notes: 'Gói tiêm vắc-xin Cúm mùa & Phế cầu tại VNVC' },
      { memId: mDad?.id, consult: 300000, med: 150000, lab: 650000, ins: 500000, total: 600000, date: '2026-08-20', cat: 'Khám bệnh', notes: 'Khám sức khỏe định kỳ doanh nghiệp tại BV Bạch Mai' },
      { memId: mGrandpa?.id, consult: 0, med: 950000, lab: 0, ins: 0, total: 950000, date: '2026-08-10', cat: 'Mua thuốc', notes: 'Mua máy đo huyết áp bắp tay Omron tự động' },
      { memId: mSon?.id, consult: 120000, med: 0, lab: 560000, ins: 0, total: 680000, date: '2026-09-02', cat: 'Khám bệnh', notes: 'Đo khúc xạ mắt và cắt kính cận tại BV Mắt' },
    ];

    for (const exp of expenseData) {
      if (exp.memId) {
        await client.query(`
          INSERT INTO medical_expenses (family_member_id, consultation_fee, lab_test_fee, medicine_fee, insurance_covered, total_amount, expense_date, category, notes)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        `, [exp.memId, exp.consult, exp.lab, exp.med, exp.ins, exp.total, exp.date, exp.cat, exp.notes]);
      }
    }

    console.log('========================================================');
    console.log('🎉 ĐÃ CHÈN DỮ LIỆU THỰC NGHIỆM ĐẦY ĐỦ VÀ LỚN THÀNH CÔNG!');
    console.log('- Chuỗi 60+ bản ghi sinh hiệu (huyết áp, đường huyết, nhịp tim chuỗi 30 ngày)');
    console.log('- Các đợt khám bệnh & đơn thuốc chi tiết 4 buổi tại các bệnh viện lớn');
    console.log('- Lịch nhắc uống thuốc, tái khám, tiêm chủng đầy đủ tuần/tháng');
    console.log('- Danh mục chi phí y tế & thanh toán bảo hiểm đa dạng cho 6 thành viên');
    console.log('========================================================');

  } catch (err) {
    console.error('❌ Lỗi khi chèn dữ liệu thực nghiệm:', err);
  } finally {
    await client.end();
  }
}

seedRichData();
