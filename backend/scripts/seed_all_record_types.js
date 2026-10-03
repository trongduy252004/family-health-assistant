const { Client } = require('pg');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const connectionString = process.env.DATABASE_URL;

async function seedAllRecordTypes() {
  console.log('🚀 Đang kết nối Neon Cloud để chèn đầy đủ 5 loại hồ sơ khám bệnh...');
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  try {
    await client.connect();
    console.log('✅ Đã kết nối cơ sở dữ liệu Neon thành công.');

    const famRes = await client.query(`SELECT id FROM families WHERE invite_code = 'FH8888' LIMIT 1`);
    if (famRes.rows.length === 0) {
      console.log('❌ Không tìm thấy gia đình FH8888.');
      return;
    }
    const familyId = famRes.rows[0].id;

    const userRes = await client.query(`SELECT id FROM users WHERE email = 'demo@familyhealth.vn' LIMIT 1`);
    const userId = userRes.rows[0].id;

    const membersRes = await client.query(`SELECT id, display_name, relationship FROM family_members WHERE family_id = $1`, [familyId]);
    const members = membersRes.rows;

    const mDad = members.find(m => m.relationship === 'Bố' || m.display_name.includes('Bố'));
    const mGrandpa = members.find(m => m.relationship === 'Ông Nội' || m.display_name.includes('Ông'));
    const mGrandma = members.find(m => m.relationship === 'Bà Nội' || m.display_name.includes('Bà'));
    const mDaughter = members.find(m => m.relationship === 'Con Gái' || m.display_name.includes('Con Gái'));
    const mSon = members.find(m => m.relationship === 'Con Trai' || m.display_name.includes('Con Trai'));

    if (!mDad) {
      console.log('❌ Không tìm thấy tài khoản Bố.');
      return;
    }

    console.log('📋 Đang chèn đầy đủ 5 phân loại khám cho BỐ (Chủ hộ - tài khoản đang chọn mặc định)...');

    // 1. Khám mới (new_exam)
    const recDadNew = await client.query(`
      INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, examination_date)
      VALUES ($1, $2, 'Bệnh viện Tai Mũi Họng Trung Ương', 'new_exam', 'Đau rát họng, nuốt vướng và sốt nhẹ 38°C', 'Viêm họng cấp do thay đổi thời tiết', 'Uống nhiều nước ấm, súc miệng nước muối sinh lý, nghỉ ngơi', '2026-09-28')
      RETURNING id;
    `, [mDad.id, userId]);

    const presDadNew = await client.query(`
      INSERT INTO prescriptions (medical_record_id, prescription_name)
      VALUES ($1, 'Đơn thuốc điều trị Viêm họng cấp') RETURNING id;
    `, [recDadNew.rows[0].id]);

    await client.query(`
      INSERT INTO medications (prescription_id, name, dosage, frequency, timing, instructions, start_date)
      VALUES 
        ($1, 'Augmentin 1g (Amoxicillin/Clavulanate)', '1 viên', '2 lần/ngày', '{"morning": true, "noon": false, "evening": true, "night": false}'::jsonb, 'after_meal', '2026-09-28'),
        ($1, 'Panadol Extra 500mg', '1 viên', 'Khi sốt hoặc đau đầu', '{"morning": false, "noon": false, "evening": false, "night": false}'::jsonb, 'after_meal', '2026-09-28');
    `, [presDadNew.rows[0].id]);

    // 2. Tái khám (re_exam)
    const recDadRe = await client.query(`
      INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, examination_date)
      VALUES ($1, $2, 'Bệnh viện Bạch Mai - Khoa Tiêu hóa', 're_exam', 'Tái khám sau đợt điều trị viêm dạ dày HP (-)', 'Viêm loét dạ dày tá tràng thể nhẹ đã hồi phục tốt', 'Niêm mạc dạ dày liền sẹo tốt. Ngừng thuốc kháng sinh, duy trì lối sống lành mạnh', '2026-09-12')
      RETURNING id;
    `, [mDad.id, userId]);

    const presDadRe = await client.query(`
      INSERT INTO prescriptions (medical_record_id, prescription_name)
      VALUES ($1, 'Đơn thuốc củng cố niêm mạc dạ dày') RETURNING id;
    `, [recDadRe.rows[0].id]);

    await client.query(`
      INSERT INTO medications (prescription_id, name, dosage, frequency, timing, instructions, start_date)
      VALUES 
        ($1, 'Nexium Mups 40mg (Esomeprazole)', '1 viên', '1 lần/ngày', '{"morning": true, "noon": false, "evening": false, "night": false}'::jsonb, 'before_meal', '2026-09-12');
    `, [presDadRe.rows[0].id]);

    // 3. Khám định kỳ (periodic_exam)
    await client.query(`
      INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, examination_date)
      VALUES ($1, $2, 'Bệnh viện Đa khoa Quốc tế Vinmec', 'periodic_exam', 'Khám sức khỏe tổng quát định kỳ thường niên 2026', 'Thể trạng tốt, chức năng tim phổi bình thường, chỉ số lipid máu ở mức cho phép', 'Tập thể dục 30 phút mỗi ngày, hạn chế đồ dầu mỡ và thức khuya', '2026-08-15');
    `, [mDad.id, userId]);

    // 4. Tiêm chủng (vaccination)
    const recDadVac = await client.query(`
      INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, examination_date)
      VALUES ($1, $2, 'Trung tâm Tiêm chủng VNVC Hà Nội', 'vaccination', 'Tiêm nhắc lại Vắc-xin Cúm mùa Tứ giá Vaxigrip Tetra 2026', 'Đủ điều kiện tiêm chủng, không có tiền sử phản vệ', 'Đã tiêm 1 liều 0.5ml bắp tay trái, theo dõi 30 phút an toàn', '2026-09-01')
      RETURNING id;
    `, [mDad.id, userId]);

    const presDadVac = await client.query(`
      INSERT INTO prescriptions (medical_record_id, prescription_name)
      VALUES ($1, 'Phiếu chứng nhận tiêm vắc-xin Cúm mùa') RETURNING id;
    `, [recDadVac.rows[0].id]);

    await client.query(`
      INSERT INTO medications (prescription_id, name, dosage, frequency, timing, instructions, start_date)
      VALUES ($1, 'Vaxigrip Tetra (Sanofi Pasteur)', '0.5ml', '1 liều duy nhất/năm', '{"morning": true, "noon": false, "evening": false, "night": false}'::jsonb, 'after_meal', '2026-09-01');
    `, [presDadVac.rows[0].id]);

    // 5. Xét nghiệm (lab_test)
    await client.query(`
      INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, examination_date)
      VALUES ($1, $2, 'Trung tâm Xét nghiệm Y khoa Medlatec', 'lab_test', 'Xét nghiệm sinh hóa máu kiểm tra men gan (ALT/AST), Ure, Creatinine', 'Men gan ALT 38 U/L, AST 32 U/L, Creatinine 82 µmol/L (Trong giới hạn tham chiếu chuẩn WHO)', 'Chức năng gan và thận hoàn toàn bình thường. Không cần điều trị thuốc', '2026-09-22');
    `, [mDad.id, userId]);

    // Cũng bổ sung cho Ông Nội (Tái khám, Xét nghiệm, Tiêm chủng)
    if (mGrandpa) {
      console.log('👴 Đang bổ sung phân loại khám cho Ông Nội...');
      await client.query(`
        INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, examination_date)
        VALUES 
          ($1, $2, 'Viện Tim TP.HCM', 're_exam', 'Tái khám định kỳ tăng huyết áp tháng 9', 'Huyết áp kiểm soát tốt 135/85 mmHg', 'Tiếp tục duy trì phác đồ Amlodipine', '2026-09-20'),
          ($1, $2, 'Trung tâm Y khoa Medic Hòa Hảo', 'lab_test', 'Xét nghiệm điện tâm đồ (ECG) & Siêu âm tim Doppler', 'Dày thất trái nhẹ do tăng huyết áp lâu năm', 'Duy trì thuốc huyết áp, tái khám sau 3 tháng', '2026-09-10'),
          ($1, $2, 'Trung tâm Tiêm chủng VNVC', 'vaccination', 'Tiêm vắc-xin Phế cầu Prevenar 13 phòng viêm phổi người cao tuổi', 'Đủ điều kiện tiêm chủng người cao tuổi', 'Tiêm 1 mũi bắp tay, uống nhiều nước', '2026-08-05');
      `, [mGrandpa.id, userId]);
    }

    // Cũng bổ sung cho Bà Nội (Xét nghiệm, Tái khám)
    if (mGrandma) {
      console.log('👵 Đang bổ sung phân loại khám cho Bà Nội...');
      await client.query(`
        INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, examination_date)
        VALUES 
          ($1, $2, 'Bệnh viện Chợ Rẫy - Khoa Khám bệnh', 'periodic_exam', 'Khám sức khỏe người cao tuổi & BHYT', 'Đái tháo đường type 2, loãng xương độ 1', 'Uống bổ sung Canxi Nano và Vitamin D3', '2026-08-25'),
          ($1, $2, 'Trung tâm Xét nghiệm Diag', 'lab_test', 'Xét nghiệm đường huyết đói & HbA1c 3 tháng', 'HbA1c 6.8% (Đạt mục tiêu kiểm soát theo khuyến cáo ADA/WHO < 7.0%)', 'Chỉ số kiểm soát đường huyết rất khả quan', '2026-09-16');
      `, [mGrandma.id, userId]);
    }

    // Bổ sung cho Con Gái Út (Khám mới, Tái khám, Khám định kỳ)
    if (mDaughter) {
      console.log('👧 Đang bổ sung phân loại khám cho Bé Gái Út...');
      await client.query(`
        INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, examination_date)
        VALUES 
          ($1, $2, 'Bệnh viện Nhi Đồng 1', 'new_exam', 'Sốt nhẹ và ho húng hắng buổi đêm', 'Viêm đường hô hấp trên thể nhẹ', 'Uống siro thảo dược, nhỏ mũi nước muối ấm', '2026-09-24'),
          ($1, $2, 'Phòng khám Đa khoa Nhi Sài Gòn', 're_exam', 'Tái khám sau khi hết sốt', 'Họng hết đỏ, phổi trong, ăn ngủ tốt', 'Ngừng thuốc, cho trẻ uống nhiều nước cam', '2026-09-27'),
          ($1, $2, 'Trường Tiểu học & Trạm Y tế Phường', 'periodic_exam', 'Khám sức khỏe đầu năm học 2026-2027', 'Chiều cao 125cm, cân nặng 25kg (BMI 16.0 bình thường chuẩn WHO)', 'Mắt 10/10, răng miệng tốt', '2026-09-05');
      `, [mDaughter.id, userId]);
    }

    console.log('========================================================');
    console.log('🎉 ĐÃ CHÈN ĐẦY ĐỦ 5 PHÂN LOẠI KHÁM CHO MỌI THÀNH VIÊN THÀNH CÔNG!');
    console.log('- 🩺 Khám mới (new_exam)');
    console.log('- 🔄 Tái khám (re_exam)');
    console.log('- 📅 Khám định kỳ (periodic_exam)');
    console.log('- 💉 Tiêm chủng (vaccination)');
    console.log('- 🧪 Xét nghiệm (lab_test)');
    console.log('Bất kỳ ai khi chọn bất kỳ phân loại lọc nào cũng có dữ liệu chuẩn đẹp!');
    console.log('========================================================');
  } catch (err) {
    console.error('❌ Lỗi khi chèn dữ liệu 5 loại hồ sơ khám:', err);
  } finally {
    await client.end();
  }
}

seedAllRecordTypes();
