const { Client } = require('pg');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const connectionString = process.env.DATABASE_URL;

async function seedComplete() {
  console.log('🚀 Đang kết nối Neon Cloud để chèn hồ sơ đầy đủ cho TẤT CẢ 6 thành viên...');
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  try {
    await client.connect();

    const famRes = await client.query(`SELECT id FROM families WHERE invite_code = 'FH8888' LIMIT 1`);
    const familyId = famRes.rows[0].id;
    const userRes = await client.query(`SELECT id FROM users WHERE email = 'demo@familyhealth.vn' LIMIT 1`);
    const userId = userRes.rows[0].id;

    const membersRes = await client.query(`SELECT id, display_name, relationship FROM family_members WHERE family_id = $1`, [familyId]);
    const members = membersRes.rows;

    const mMom = members.find(m => m.relationship?.includes('Mẹ') || m.display_name.includes('Mẹ'));
    const mSon = members.find(m => m.relationship === 'Con Trai' || m.display_name.includes('Con Trai'));
    const mGrandpa = members.find(m => m.relationship === 'Ông Nội' || m.display_name.includes('Ông'));
    const mGrandma = members.find(m => m.relationship === 'Bà Nội' || m.display_name.includes('Bà'));
    const mDaughter = members.find(m => m.relationship === 'Con Gái' || m.display_name.includes('Con Gái'));

    // 1. Hồ sơ cho Mẹ (đủ 5 loại)
    if (mMom) {
      console.log('👩 Chèn 5 loại khám cho Mẹ...');
      await client.query(`
        INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, examination_date)
        VALUES 
          ($1, $2, 'Bệnh viện Phụ Sản Trung Ương', 'new_exam', 'Khám sức khỏe phụ khoa và tầm soát cổ tử cung', 'Sức khỏe sinh sản hoàn toàn bình thường', 'Duy trì vệ sinh, tái khám định kỳ sau 1 năm', '2026-09-10'),
          ($1, $2, 'Bệnh viện Nội tiết Trung Ương', 're_exam', 'Tái khám tuyến giáp sau đợt điều trị bướu giáp nhân nhỏ', 'Nhân thùy phải TIRADS 2 lành tính, kích thước không đổi', 'Không cần can thiệp phẫu thuật, siêu âm kiểm tra sau 6 tháng', '2026-09-15'),
          ($1, $2, 'Bệnh viện Hồng Ngọc', 'periodic_exam', 'Khám sức khỏe tổng quát phụ nữ trên 40 tuổi', 'Chỉ số canxi huyết và mật độ xương bình thường', 'Tăng cường vận động ngoài trời, bổ sung canxi tự nhiên từ sữa', '2026-08-18'),
          ($1, $2, 'Trung tâm Tiêm chủng VNVC', 'vaccination', 'Tiêm vắc-xin HPV Gardasil 9 & Vắc-xin Cúm mùa', 'Đủ tiêu chuẩn tiêm chủng an toàn', 'Đã tiêm 1 mũi bắp, dặn dò theo dõi tại nhà', '2026-08-20'),
          ($1, $2, 'Trung tâm Xét nghiệm Medlatec', 'lab_test', 'Xét nghiệm chức năng tuyến giáp T3, T4, TSH & Mỡ máu', 'TSH 2.1 mIU/L, Lipid máu hoàn toàn bình thường', 'Chức năng nội tiết ổn định', '2026-09-02');
      `, [mMom.id, userId]);
    }

    // 2. Hồ sơ cho Con Trai (đủ 5 loại)
    if (mSon) {
      console.log('👦 Chèn 5 loại khám cho Con Trai (16 tuổi)...');
      await client.query(`
        INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, examination_date)
        VALUES 
          ($1, $2, 'Bệnh viện Mắt Trung Ương', 'new_exam', 'Nhìn mờ khi nhìn bảng, mỏi mắt sau khi học bài', 'Cận thị học đường hai mắt: MP -2.25D, MT -2.50D', 'Đã cấp đơn kính, dặn dò nghỉ ngơi mắt sau mỗi 45 phút học', '2026-09-03'),
          ($1, $2, 'Bệnh viện Mắt Trung Ương', 're_exam', 'Tái khám kiểm tra độ thích ứng của kính mới', 'Thị lực sau chỉnh kính đạt 10/10 hai mắt', 'Đeo kính đúng độ khi học tập', '2026-09-17'),
          ($1, $2, 'Y tế Trường THPT Chu Văn An', 'periodic_exam', 'Khám thể lực học sinh đầu năm học', 'Chiều cao 171cm, cân nặng 59kg, tim phổi tốt', 'Đủ điều kiện tham gia các môn giáo dục thể chất', '2026-09-05'),
          ($1, $2, 'Trung tâm Tiêm chủng VNVC', 'vaccination', 'Tiêm vắc-xin Uốn ván - Bạch hầu hấp phụ (Td)', 'Đủ điều kiện tiêm mũi nhắc lại lứa tuổi thanh thiếu niên', 'Tiêm 1 liều 0.5ml bắp tay, theo dõi 30 phút bình thường', '2026-08-12'),
          ($1, $2, 'Trung tâm Y khoa Medlatec', 'lab_test', 'Xét nghiệm công thức máu toàn phần (CBC)', 'Bạch cầu, Hồng cầu, Tiểu cầu trong ngưỡng bình thường', 'Không có dấu hiệu thiếu máu hay nhiễm trùng', '2026-08-28');
      `, [mSon.id, userId]);
    }

    // 3. Bổ sung cho Ông Nội (re_exam)
    if (mGrandpa) {
      await client.query(`
        INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, examination_date)
        VALUES ($1, $2, 'Bệnh viện Tim Tâm Đức', 're_exam', 'Tái khám định kỳ sau 1 tháng dùng Amlodipine', 'Huyết áp dao động nhẹ 138/85 mmHg, nhịp xoang đều 74 bpm', 'Duy trì thuốc mỗi sáng, tránh căng thẳng', '2026-09-29');
      `, [mGrandpa.id, userId]);
    }

    // 4. Bổ sung cho Bà Nội (new_exam, re_exam, vaccination)
    if (mGrandma) {
      await client.query(`
        INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, examination_date)
        VALUES 
          ($1, $2, 'Bệnh viện Thống Nhất', 'new_exam', 'Đau khớp gối khi lên xuống cầu thang', 'Thoái hóa khớp gối hai bên độ 2', 'Uống bổ sung Glucosamine, tập co duỗi nhẹ nhàng', '2026-09-08'),
          ($1, $2, 'Bệnh viện Đại học Y Dược TP.HCM', 're_exam', 'Tái khám đường huyết sau điều chỉnh liều Metformin', 'Đường huyết đói 6.5 mmol/L (kiểm soát tốt)', 'Tiếp tục duy trì phác đồ hiện tại', '2026-09-22'),
          ($1, $2, 'Trung tâm Tiêm chủng VNVC', 'vaccination', 'Tiêm phòng vắc-xin Phế cầu khuẩn người lớn tuổi', 'Đủ điều kiện tiêm phòng mạn tính', 'Tiêm bắp tay trái an toàn', '2026-08-10');
      `, [mGrandma.id, userId]);
    }

    // 5. Bổ sung xét nghiệm cho Bé Gái Út
    if (mDaughter) {
      await client.query(`
        INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, examination_date)
        VALUES ($1, $2, 'Bệnh viện Nhi Đồng 2', 'lab_test', 'Xét nghiệm định lượng Canxi, Kẽm và Vi chất dinh dưỡng', 'Canxi ion 1.18 mmol/L, Kẽm trong giới hạn bình thường', 'Thể trạng phát triển chuẩn WHO, không còi xương', '2026-09-12');
      `, [mDaughter.id, userId]);
    }

    console.log('✅ Đã bổ sung thành công đầy đủ 5 loại hồ sơ cho toàn bộ 6 thành viên!');
  } catch (e) {
    console.error('❌ Lỗi:', e);
  } finally {
    await client.end();
  }
}

seedComplete();
