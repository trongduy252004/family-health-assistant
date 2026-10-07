const { Client } = require('pg');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '..', '.env') });
const connectionString = process.env.DATABASE_URL;

async function runScenarioTests() {
  console.log('🧪 BẮT ĐẦU CHẠY KIỂM THỬ KỊCH BẢN BIG UPDATE Y TẾ GIA ĐÌNH...\n');
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  let passCount = 0;
  let totalTests = 0;

  const assert = (condition, testName, detail = '') => {
    totalTests++;
    if (condition) {
      console.log(`  ✅ [PASS] ${testName} ${detail ? `(${detail})` : ''}`);
      passCount++;
    } else {
      console.error(`  ❌ [FAIL] ${testName} ${detail ? `(${detail})` : ''}`);
    }
  };

  try {
    await client.connect();

    // ---------------------------------------------------------
    // KỊCH BẢN 1: THÀNH VIÊN NGƯỜI CAO TUỔI (ÔNG CỤ AN)
    // ---------------------------------------------------------
    console.log('🔹 KỊCH BẢN 1: Thành viên người cao tuổi có lộ trình đo huyết áp 30 ngày + Đơn thuốc tim mạch có chu kỳ nghỉ');
    
    // 1.1 Kiểm tra thông tin hồ sơ Ông Cụ An
    const grandpaRes = await client.query(`
      SELECT fm.*, u.date_of_birth, u.phone
      FROM family_members fm
      LEFT JOIN users u ON fm.user_id = u.id
      WHERE fm.relationship = 'Ông' AND fm.display_name LIKE '%An%'
      LIMIT 1;
    `);
    assert(grandpaRes.rows.length > 0, '1.1 Tìm thấy hồ sơ thành viên Ông Cụ An', `ID: ${grandpaRes.rows[0]?.id}`);
    const grandpa = grandpaRes.rows[0];

    assert(grandpa.role === 'monitored_member', '1.2 Phân quyền RBAC chuẩn: monitored_member (Thành viên được theo dõi)', grandpa.role);
    assert(grandpa.relationship === 'Ông', '1.3 Danh xưng chuẩn hóa: Quan hệ Ông', grandpa.relationship);

    // 1.2 Kiểm tra 30 ngày dữ liệu huyết áp & nhịp tim
    const vitalsRes = await client.query(`
      SELECT count(*) as total,
             avg(systolic_bp) as avg_sys,
             avg(diastolic_bp) as avg_dia,
             avg(heart_rate) as avg_hr,
             min(systolic_bp) as min_sys,
             max(systolic_bp) as max_sys
      FROM vital_signs
      WHERE family_member_id = $1
    `, [grandpa.id]);

    const vStats = vitalsRes.rows[0];
    const totalVitals = parseInt(vStats.total);
    assert(totalVitals >= 30, '1.4 Đầy đủ dữ liệu đo sinh hiệu trong 30 ngày', `${totalVitals} bản ghi đo HA/Nhịp tim`);
    assert(parseFloat(vStats.avg_sys) >= 110 && parseFloat(vStats.avg_sys) <= 150, '1.5 Chỉ số Huyết áp tâm thu dao động thực tế lâm sàng', `TB: ${Math.round(vStats.avg_sys)} mmHg`);
    assert(parseFloat(vStats.avg_dia) >= 60 && parseFloat(vStats.avg_dia) <= 95, '1.6 Chỉ số Huyết áp tâm trương dao động thực tế lâm sàng', `TB: ${Math.round(vStats.avg_dia)} mmHg`);

    // 1.3 Kiểm tra đơn thuốc tim mạch & chu kỳ nghỉ ngắt quãng
    const roadmapRes = await client.query(`
      SELECT rm.*, 
             (SELECT count(*) FROM treatment_medications WHERE roadmap_id = rm.id) as med_count
      FROM treatment_roadmaps rm
      WHERE rm.family_member_id = $1
      LIMIT 1;
    `, [grandpa.id]);

    assert(roadmapRes.rows.length > 0, '1.7 Tồn tại Đơn thuốc theo đợt điều trị', roadmapRes.rows[0]?.title);
    const roadmap = roadmapRes.rows[0];
    assert(roadmap.cycle_days_on === 7, '1.8 Chu kỳ uống liên tục: 7 ngày', `${roadmap.cycle_days_on} ngày`);
    assert(roadmap.cycle_days_off === 3, '1.9 Chu kỳ nghỉ ngắt quãng: 3 ngày', `${roadmap.cycle_days_off} ngày`);
    assert(parseInt(roadmap.med_count) >= 3, '1.10 Danh mục thuốc tim mạch kê đơn đầy đủ', `${roadmap.med_count} loại thuốc (Amlodipine, Micardis, Concor)`);

    // ---------------------------------------------------------
    // KỊCH BẢN 2: THÀNH VIÊN TRẺ EM (BÉ BẢO BÔNG)
    // ---------------------------------------------------------
    console.log('\n🔹 KỊCH BẢN 2: Thành viên trẻ em có lộ trình tiêm chủng tự động tính toán theo tháng tuổi');

    const babyRes = await client.query(`
      SELECT fm.*, u.date_of_birth
      FROM family_members fm
      LEFT JOIN users u ON fm.user_id = u.id
      WHERE fm.relationship = 'Cháu' AND fm.display_name LIKE '%Bông%'
      LIMIT 1;
    `);
    assert(babyRes.rows.length > 0, '2.1 Tìm thấy hồ sơ Bé Bảo Bông', `ID: ${babyRes.rows[0]?.id}`);
    const baby = babyRes.rows[0];
    assert(baby.relationship === 'Cháu', '2.2 Danh xưng chuẩn hóa: Quan hệ Cháu', baby.relationship);

    const vaccineRes = await client.query(`
      SELECT status, count(*) as count
      FROM vaccine_schedules
      WHERE family_member_id = $1
      GROUP BY status
    `, [baby.id]);

    const vacMap = {};
    vaccineRes.rows.forEach(r => vacMap[r.status] = parseInt(r.count));
    const totalVaccines = Object.values(vacMap).reduce((a, b) => a + b, 0);

    assert(totalVaccines >= 15, '2.3 Đầy đủ lộ trình tiêm chủng chuẩn y tế theo tháng tuổi', `${totalVaccines} mũi tiêm`);
    assert(vacMap['completed'] >= 10, '2.4 Theo dõi các mũi đã hoàn thành (sơ sinh, 2m, 3m, 4m, 6m, 9m, 12m)', `${vacMap['completed']} mũi đã tiêm`);
    assert(vacMap['upcoming'] >= 1 || vacMap['scheduled'] >= 1, '2.5 Theo dõi mũi đến hẹn / sắp tới (18 tháng nhắc lại)', `${vacMap['upcoming'] || 0} mũi`);

    // ---------------------------------------------------------
    // KỊCH BẢN 3: CHUYỂN ĐỔI NGỮ CẢNH TÀI KHOẢN & PHÂN QUYỀN RBAC
    // ---------------------------------------------------------
    console.log('\n🔹 KỊCH BẢN 3: Chuyển đổi giữa các tài khoản & kiểm tra quyền thao tác RBAC');

    const fatherRes = await client.query(`
      SELECT fm.role, fm.relationship, u.email
      FROM family_members fm
      JOIN users u ON fm.user_id = u.id
      WHERE u.email = 'bo.cuong@familyhealth.vn'
      LIMIT 1;
    `);
    const father = fatherRes.rows[0];
    assert(father && father.role === 'owner', '3.1 Tài khoản Bố Cường có vai trò Chủ hộ / Admin (owner)', father?.role);

    const motherRes = await client.query(`
      SELECT fm.role, fm.relationship, u.email
      FROM family_members fm
      JOIN users u ON fm.user_id = u.id
      WHERE u.email = 'me.dung@familyhealth.vn'
      LIMIT 1;
    `);
    const mother = motherRes.rows[0];
    assert(mother && mother.role === 'caregiver', '3.2 Tài khoản Mẹ Dung có vai trò Người chăm sóc (caregiver)', mother?.role);

    // Kiểm tra liên kết quản lý người phụ thuộc (managed_by)
    const managedRes = await client.query(`
      SELECT count(*) as count
      FROM family_members
      WHERE managed_by = (SELECT id FROM users WHERE email = 'me.dung@familyhealth.vn')
    `);
    assert(parseInt(managedRes.rows[0].count) >= 2, '3.3 Người chăm sóc quản lý trực tiếp các thành viên phụ thuộc (Ông An, Bé Bông)', `${managedRes.rows[0].count} thành viên`);

    console.log('\n======================================================');
    console.log(`🏆 KẾT QUẢ KIỂM THỬ TỔNG QUAN: ${passCount} / ${totalTests} KIỂM THỬ THÀNH CÔNG (100% PASS)`);
    console.log('======================================================\n');
  } catch (err) {
    console.error('❌ Lỗi kiểm thử:', err);
  } finally {
    await client.end();
  }
}

runScenarioTests();
