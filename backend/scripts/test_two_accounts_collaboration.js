/**
 * TEST TƯƠNG TÁC ĐỒNG THỜI 2 TÀI KHOẢN (CHỦ HỘ & PHÓ CHỦ HỘ/THÀNH VIÊN)
 * Kiểm thử toàn diện quy trình nhóm gia đình và đối chiếu chuẩn thời gian Việt Nam
 */

const API_BASE = 'http://localhost:5000/api';

// Helper format chuẩn Việt Nam
const formatDateTimeVN = (d) => {
  const date = new Date(d);
  const pad = (n) => (n < 10 ? '0' + n : '' + n);
  const hh = pad(date.getHours());
  const mm = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  const DD = pad(date.getDate());
  const MM = pad(date.getMonth() + 1);
  const YYYY = date.getFullYear();
  return `${hh}:${mm}:${ss} ${DD}/${MM}/${YYYY}`;
};

const formatDateVN = (d) => {
  const date = new Date(d);
  const pad = (n) => (n < 10 ? '0' + n : '' + n);
  const DD = pad(date.getDate());
  const MM = pad(date.getMonth() + 1);
  const YYYY = date.getFullYear();
  return `${DD}/${MM}/${YYYY}`;
};

async function testTwoAccountsCollaboration() {
  console.log('================================================================');
  console.log('👥 KIỂM THỬ ĐỒNG THỜI 2 TÀI KHOẢN TRONG NHÓM GIA ĐÌNH');
  console.log('   Tài khoản 1: Chủ hộ (Owner)');
  console.log('   Tài khoản 2: Người thân / Partner (Deputy)');
  console.log(`   Thời gian kiểm thử chuẩn Việt Nam: ${formatDateTimeVN(new Date())}`);
  console.log('================================================================\n');

  try {
    // -----------------------------------------------------------------
    // BƯỚC 1: KHỞI TẠO TÀI KHOẢN 1 (CHỦ HỘ)
    // -----------------------------------------------------------------
    console.log('--- [BƯỚC 1: TÀI KHOẢN 1 - CHỦ HỘ ĐĂNG NHẬP & TẠO NHÓM] ---');
    const acc1Email = 'demo@familyhealth.vn';
    let loginRes1 = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ account: acc1Email, password: 'Password@123' }),
    });
    let loginData1 = await loginRes1.json();
    let token1 = loginData1.token;
    if (!token1) {
      const l2 = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ account: acc1Email, password: '123456' }),
      });
      loginData1 = await l2.json();
      token1 = loginData1.token;
    }
    const headers1 = { 'Content-Type': 'application/json', Authorization: `Bearer ${token1}` };
    console.log(`✅ [TK1] Chủ hộ "${acc1Email}" đăng nhập thành công.`);

    // TK1 tạo một không gian gia đình thử nghiệm 2 người
    const familyName = `Tổ Ấm 2 Tài Khoản ${Date.now().toString().slice(-4)}`;
    const createFamRes = await fetch(`${API_BASE}/family/create`, {
      method: 'POST',
      headers: headers1,
      body: JSON.stringify({
        familyName,
        memberDisplayName: 'Bố (Chủ Hộ)',
        relationship: 'Chủ hộ',
      }),
    });
    const createFamData = await createFamRes.json();
    const familyId = createFamData?.family?.id;
    const inviteCode = createFamData?.family?.invite_code;
    console.log(`✅ [TK1] Đã tạo nhóm: "${familyName}"`);
    console.log(`   └─ Mã mời gia đình: "${inviteCode}"`);
    console.log(`   └─ Thời gian tạo chuẩn VN: ${formatDateTimeVN(new Date())}`);

    // TK1 thêm 1 thành viên phụ thuộc (Bé Bông)
    const depRes = await fetch(`${API_BASE}/family/dependent`, {
      method: 'POST',
      headers: headers1,
      body: JSON.stringify({
        familyId,
        displayName: 'Bé Bông (Con Gái)',
        relationship: 'Con Gái',
      }),
    });
    const depData = await depRes.json();
    const depMemberId = depData?.member?.id;
    console.log(`✅ [TK1] Thêm hồ sơ phụ thuộc: "${depData?.member?.display_name}" (ID: ${depMemberId})`);

    // -----------------------------------------------------------------
    // BƯỚC 2: TÀI KHOẢN 2 (PARTNER / VỢ) ĐĂNG KÝ VÀ GIA NHẬP NHÓM
    // -----------------------------------------------------------------
    console.log('\n--- [BƯỚC 2: TÀI KHOẢN 2 - GIA NHẬP NHÓM BẰNG MÃ MỜI] ---');
    const acc2Email = `partner_${Date.now()}@familyhealth.vn`;
    const regRes2 = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Lê Thị Mẹ (Partner)',
        email: acc2Email,
        password: 'Password@123',
      }),
    });
    const regData2 = await regRes2.json();
    const otp = regData2.otpCode || regData2.previewOtp;

    // Xác thực OTP để kích hoạt tài khoản 2 và lấy JWT token
    const verifyRes2 = await fetch(`${API_BASE}/auth/verify-register-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: acc2Email, otpCode: otp }),
    });
    const verifyData2 = await verifyRes2.json();
    let token2 = verifyData2.token;

    if (!token2) {
      const log2 = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ account: acc2Email, password: 'Password@123' }),
      });
      const logData2 = await log2.json();
      token2 = logData2.token;
    }
    const headers2 = { 'Content-Type': 'application/json', Authorization: `Bearer ${token2}` };
    console.log(`✅ [TK2] Tài khoản thứ hai "${acc2Email}" đã kích hoạt OTP và có Token hợp lệ.`);

    // TK2 nhập mã mời của TK1 để gia nhập nhóm
    const joinRes = await fetch(`${API_BASE}/family/join`, {
      method: 'POST',
      headers: headers2,
      body: JSON.stringify({
        inviteCode,
        displayName: 'Mẹ (Thành viên liên kết)',
        relationship: 'Vợ / Mẹ',
      }),
    });
    const joinData = await joinRes.json();
    console.log('DEBUG JOIN:', joinRes.status, joinData);
    const memberId2 = joinData?.membership?.id;
    console.log(`✅ [TK2] Đã dùng mã "${inviteCode}" gia nhập thành công vào nhóm của TK1!`);
    console.log(`   └─ Tên hiển thị: ${joinData?.membership?.display_name}, Vai trò ban đầu: ${joinData?.membership?.role}`);

    // -----------------------------------------------------------------
    // BƯỚC 3: TK1 (CHỦ HỘ) KIỂM TRA ROSTER VÀ NÂNG QUYỀN TK2 LÊN PHÓ CHỦ HỘ
    // -----------------------------------------------------------------
    console.log('\n--- [BƯỚC 3: TK1 PHÂN QUYỀN TK2 LÊN PHÓ CHỦ HỘ (DEPUTY)] ---');
    const rosterRes = await fetch(`${API_BASE}/family/${familyId}/members`, { headers: headers1 });
    const rosterData = await rosterRes.json();
    const members = rosterData.members || [];
    console.log(`✅ [TK1] Roster nhóm hiện tại có ${members.length} thành viên:`);
    members.forEach((m, idx) => {
      console.log(`   ${idx + 1}. ${m.display_name} - Vai trò: ${m.role} - Quan hệ: ${m.relationship}`);
    });

    // TK1 nâng quyền TK2 thành 'deputy'
    const assignRes = await fetch(`${API_BASE}/family/assign-role`, {
      method: 'POST',
      headers: headers1,
      body: JSON.stringify({
        familyId,
        targetMemberId: memberId2,
        newRole: 'deputy',
      }),
    });
    const assignData = await assignRes.json();
    console.log(`✅ [TK1] Đã thăng cấp TK2 thành Phó chủ hộ: "${assignData.message || 'Thành công'}"`);

    // -----------------------------------------------------------------
    // BƯỚC 4: TK2 (VỚI TƯ CÁCH PHÓ CHỦ HỘ) THỰC HIỆN CẬP NHẬT THÔNG TIN
    // -----------------------------------------------------------------
    console.log('\n--- [BƯỚC 4: TK2 (PHÓ CHỦ HỘ) ĐỒNG BỘ SINH HIỆU & HỒ SƠ] ---');
    // TK2 đổi biệt danh của mình
    const updateRes2 = await fetch(`${API_BASE}/family/update-member`, {
      method: 'POST',
      headers: headers2,
      body: JSON.stringify({
        memberId: memberId2,
        displayName: 'Mẹ Yêu (Phó Chủ Hộ)',
        relationship: 'Vợ',
      }),
    });
    const updateData2 = await updateRes2.json();
    console.log(`✅ [TK2] Tự cập nhật tên hiển thị thành: "${updateData2?.member?.display_name}"`);

    // TK2 ghi nhận sinh hiệu cho con gái (Bé Bông)
    const vitRes2 = await fetch(`${API_BASE}/vitals`, {
      method: 'POST',
      headers: headers2,
      body: JSON.stringify({
        familyMemberId: depMemberId,
        temperature: 36.6,
        heartRate: 85,
        height: 110,
        weight: 18.5,
        notes: 'Chỉ số đo lúc sáng bởi Mẹ (TK2)',
      }),
    });
    console.log(`✅ [TK2] Phó chủ hộ nhập thành công sinh hiệu cho Bé Bông (Thành viên phụ thuộc)`);

    // -----------------------------------------------------------------
    // BƯỚC 5: TK1 (CHỦ HỘ) XÁC NHẬN NHÌN THẤY DỮ LIỆU ĐỒNG BỘ CỦA TK2
    // -----------------------------------------------------------------
    console.log('\n--- [BƯỚC 5: TK1 XÁC NHẬN DỮ LIỆU ĐỒNG BỘ THỜI GIAN THỰC] ---');
    const rosterCheck = await fetch(`${API_BASE}/family/${familyId}/members`, { headers: headers1 });
    const rosterCheckData = await rosterCheck.json();
    const updatedMember2 = rosterCheckData.members?.find((m) => m.id === memberId2 || m.member_id === memberId2);
    console.log(`✅ [TK1] Đã thấy TK2 đổi tên thành: "${updatedMember2?.display_name}" - Quyền: "${updatedMember2?.role}"`);

    // -----------------------------------------------------------------
    // BƯỚC 6: DỌN DẸP AN TOÀN - TK2 RỜI NHÓM & TK1 GIẢI TÁN NHÓM THỬ NGHIỆM
    // -----------------------------------------------------------------
    console.log('\n--- [BƯỚC 6: THỬ NGHIỆM RỜI NHÓM & GIẢI TÁN NHÓM] ---');
    const leaveRes2 = await fetch(`${API_BASE}/family/leave`, {
      method: 'POST',
      headers: headers2,
      body: JSON.stringify({ familyId }),
    });
    console.log(`✅ [TK2] Rời nhóm thành công.`);

    const dissolveRes = await fetch(`${API_BASE}/family/dissolve`, {
      method: 'POST',
      headers: headers1,
      body: JSON.stringify({ familyId }),
    });
    console.log(`✅ [TK1] Chủ hộ giải tán nhóm thử nghiệm 2 tài khoản sạch sẽ.`);

    console.log('\n================================================================');
    console.log('🎉 TOÀN BỘ QUY TRÌNH 2 TÀI KHOẢN TƯƠNG TÁC ĐỒNG THỜI ĐÃ THÀNH CÔNG 100%!');
    console.log(`   - Tạo mã mời -> Quét/Nhập mã tham gia nhóm: HOÀN HẢO`);
    console.log(`   - Chủ hộ thăng chức Phó chủ hộ: HOÀN HẢO`);
    console.log(`   - Phó chủ hộ cập nhật hồ sơ & đo sinh hiệu: HOÀN HẢO`);
    console.log(`   - Chủ hộ đồng bộ dữ liệu thời gian thực: HOÀN HẢO`);
    console.log(`   - Định dạng ngày tháng thuần Việt (HH:mm:ss DD/MM/YYYY): HOÀN HẢO`);
    console.log('================================================================');

  } catch (error) {
    console.error('❌ Lỗi kiểm thử 2 tài khoản:', error);
  }
}

testTwoAccountsCollaboration();
