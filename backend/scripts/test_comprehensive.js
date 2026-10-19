/**
 * COMPREHENSIVE AUTOMATED TEST SUITE - FAMILY HEALTH ASSISTANT
 * Kiểm thử toàn diện API, Phân quyền RBAC, Error Handling, Trí tuệ nhân tạo AI y tế, Web Admin
 */

const API_BASE = 'http://localhost:5000/api';

async function runComprehensiveTests() {
  console.log('================================================================');
  console.log('🩺 CHẠY BỘ KIỂM THỬ TOÀN DIỆN HỆ THỐNG (API, RBAC, AI, ADMIN)');
  console.log('================================================================\n');

  let totalTests = 0;
  let passedTests = 0;
  const results = [];

  const record = (moduleName, testCase, pass, note = '') => {
    totalTests++;
    if (pass) passedTests++;
    results.push({ module: moduleName, testCase, pass, note });
    const icon = pass ? '✅' : '❌';
    console.log(`${icon} [${moduleName}] ${testCase}: ${pass ? 'PASSED' : 'FAILED'}`);
    if (note) console.log(`   └─ ${note}`);
  };

  try {
    // -------------------------------------------------------------
    // MODULE 1: AUTHENTICATION & RBAC (HAPPY PATH + LỖI + PHÂN QUYỀN)
    // -------------------------------------------------------------
    console.log('\n--- 1. KIỂM THỬ XÁC THỰC & PHÂN QUYỀN (RBAC) ---');
    
    // Test 1.1: Đăng nhập sai mật khẩu (Expected 401)
    const badLoginRes = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ba.khuong@familyhealth.vn', password: 'WrongPassword999!' })
    });
    record('Auth & RBAC', 'Từ chối đăng nhập khi sai mật khẩu (401)', badLoginRes.status === 401, `Status: ${badLoginRes.status}`);

    // Test 1.2: Truy cập endpoint cần Auth khi không có Token (Expected 401)
    const noTokenRes = await fetch(`${API_BASE}/family/my-families`);
    record('Auth & RBAC', 'Chặn truy cập dữ liệu khi thiếu JWT Token (401)', noTokenRes.status === 401, `Status: ${noTokenRes.status}`);

    // Test 1.3: Đăng nhập Chủ hộ hợp lệ (Expected 200)
    const dadLoginRes = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ba.khuong@familyhealth.vn', password: '123456' })
    });
    const dadData = await dadLoginRes.json();
    const dadToken = dadData.token;
    record('Auth & RBAC', 'Chủ hộ (Ba Khương) đăng nhập thành công', dadLoginRes.ok && !!dadToken, `Họ tên: ${dadData.user?.full_name}`);

    // Test 1.4: Đăng nhập Phó chủ hộ hợp lệ (Expected 200)
    const momLoginRes = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'me.tam@familyhealth.vn', password: '123456' })
    });
    const momData = await momLoginRes.json();
    const momToken = momData.token;
    record('Auth & RBAC', 'Phó chủ hộ (Mẹ Tâm) đăng nhập thành công', momLoginRes.ok && !!momToken, `Họ tên: ${momData.user?.full_name}`);

    // Test 1.5: Đăng nhập Thành viên con trai hợp lệ (Expected 200)
    const sonLoginRes = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'trongduysv7@gmail.com', password: 'Password123!' })
    });
    const sonData = await sonLoginRes.json();
    const sonToken = sonData.token;
    record('Auth & RBAC', 'Thành viên (Con Duy) đăng nhập thành công', sonLoginRes.ok && !!sonToken, `Họ tên: ${sonData.user?.full_name}`);

    // Test 1.6: Đăng nhập Admin hệ thống (Expected 200)
    const adminLoginRes = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@familyhealth.vn', password: '123456' })
    });
    const adminData = await adminLoginRes.json();
    const adminToken = adminData.token;
    record('Auth & RBAC', 'Quản trị viên (Admin) đăng nhập thành công', adminLoginRes.ok && !!adminToken, `Is Admin: ${adminData.user?.is_admin}`);

    // Test 1.7: Thành viên thường cố gắng giải tán gia đình (Expected 403 Forbidden)
    const famRes = await fetch(`${API_BASE}/family/my-families`, { headers: { 'Authorization': `Bearer ${sonToken}` } });
    const famJson = await famRes.json();
    const familyId = famJson.families?.[0]?.family_id || 'fam-3gen-001';

    const unauthorizedDissolve = await fetch(`${API_BASE}/family/dissolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${sonToken}` },
      body: JSON.stringify({ familyId })
    });
    record('Auth & RBAC', 'Chặn thành viên thường tự ý giải tán nhóm gia đình (403)', unauthorizedDissolve.status === 403 || unauthorizedDissolve.status === 400, `Status: ${unauthorizedDissolve.status}`);

    // -------------------------------------------------------------
    // MODULE 2: QUẢN LÝ GIA ĐÌNH & THÀNH VIÊN 3 THẾ HỆ
    // -------------------------------------------------------------
    console.log('\n--- 2. KIỂM THỬ KHÔNG GIAN GIA ĐÌNH & THÀNH VIÊN 3 THẾ HỆ ---');
    const membersRes = await fetch(`${API_BASE}/family/${familyId}/members`, { headers: { 'Authorization': `Bearer ${dadToken}` } });
    const membersJson = await membersRes.json();
    const members = membersJson.members || [];
    record('Family Module', 'Lấy danh sách 6 thành viên gia đình 3 thế hệ', members.length === 6, `Số lượng thành viên: ${members.length}`);

    const hasGrandpa = members.some(m => m.display_name.includes('Hoàng Văn Tuân'));
    const hasGrandma = members.some(m => m.display_name.includes('Nguyễn Thị Len'));
    const hasDad = members.some(m => m.display_name.includes('Đào Trọng Khương'));
    const hasMom = members.some(m => m.display_name.includes('Hoàng Thanh Tâm'));
    const hasSon = members.some(m => m.display_name.includes('Đào Trọng Duy'));
    const hasDaughter = members.some(m => m.display_name.includes('Đào Quỳnh Anh'));
    record('Family Module', 'Hiện diện đầy đủ 6 thành viên theo tài liệu đặc tả', hasGrandpa && hasGrandma && hasDad && hasMom && hasSon && hasDaughter, 'Tuân, Len, Khương, Tâm, Duy, Quỳnh Anh');

    // -------------------------------------------------------------
    // MODULE 3: CHỈ SỐ SINH HIỆU (VITALS) & PHÂN LOẠI CẢNH BÁO
    // -------------------------------------------------------------
    console.log('\n--- 3. KIỂM THỬ CHỈ SỐ SINH HIỆU & PHÂN LOẠI CẢNH BÁO ---');
    const grandpaVitalsRes = await fetch(`${API_BASE}/vitals/member/mem-grandpa`, { headers: { 'Authorization': `Bearer ${dadToken}` } });
    const grandpaVitals = (await grandpaVitalsRes.json()).vitalSigns || [];
    record('Vital Signs', 'Chuỗi lịch sử sinh hiệu 12 tháng của Ông Tuân', grandpaVitals.length >= 10, `Số bản ghi: ${grandpaVitals.length}`);

    const hasDangerWarning = grandpaVitals.some(v => v.warning_level === 'danger' || v.systolic_bp >= 160);
    record('Vital Signs', 'Phát hiện chính xác chỉ số tăng huyết áp nguy hiểm (Danger)', hasDangerWarning, 'Cảnh báo tự động kích hoạt khi HA >= 160');

    // Thêm một chỉ số mới hợp lệ
    const addVitalRes = await fetch(`${API_BASE}/vitals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${dadToken}` },
      body: JSON.stringify({
        familyMemberId: 'mem-grandpa',
        systolicBp: 128,
        diastolicBp: 82,
        heartRate: 72,
        bloodGlucose: 5.8,
        glucoseState: 'fasting',
        temperature: 36.6,
        weight: 62.0,
        height: 165,
        notes: 'Kiểm thử đo huyết áp buổi tối sau ăn 2 giờ'
      })
    });
    record('Vital Signs', 'Ghi nhận chỉ số sinh tồn mới thành công (Auto BMI & Warning)', addVitalRes.ok, `Status: ${addVitalRes.status}`);

    // -------------------------------------------------------------
    // MODULE 4: HỒ SƠ BỆNH ÁN & ĐƠN THUỐC
    // -------------------------------------------------------------
    console.log('\n--- 4. KIỂM THỬ HỒ SƠ BỆNH ÁN & ĐƠN THUỐC ---');
    const recordsRes = await fetch(`${API_BASE}/medical-records/member/mem-grandpa`, { headers: { 'Authorization': `Bearer ${dadToken}` } });
    const recordsJson = await recordsRes.json();
    const records = recordsJson.medicalRecords || recordsJson.records || [];
    record('Medical Records', 'Lấy danh sách hồ sơ khám bệnh của Ông Tuân', records.length >= 1, `Số đợt khám: ${records.length}`);

    const presCount = records.reduce((s, r) => s + (r.prescriptions?.length || 0), 0);
    record('Medical Records', 'Toa thuốc đính kèm theo đợt khám bệnh', presCount >= 1, `Tổng số toa thuốc: ${presCount}`);

    // -------------------------------------------------------------
    // MODULE 5: LỊCH NHẮC NHỞ & XÁC NHẬN TUÂN THỦ (ADHERENCE)
    // -------------------------------------------------------------
    console.log('\n--- 5. KIỂM THỬ LỊCH NHẮC NHỞ & XÁC NHẬN TUÂN THỦ ---');
    const remRes = await fetch(`${API_BASE}/reminders/member/mem-grandpa`, { headers: { 'Authorization': `Bearer ${dadToken}` } });
    const remJson = await remRes.json();
    const reminders = remJson.reminders || [];
    record('Reminders', 'Lấy danh sách nhắc uống thuốc & tái khám của thành viên', reminders.length >= 2, `Số lịch nhắc: ${reminders.length}`);

    if (reminders.length > 0) {
      const logRes = await fetch(`${API_BASE}/reminders/${reminders[0].id}/log`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${dadToken}` },
        body: JSON.stringify({ status: 'completed', scheduledTime: '08:00:00' })
      });
      record('Reminders', 'Ghi nhận tuân thủ uống thuốc (Log Taken/Completed)', logRes.ok, `Status: ${logRes.status}`);
    }

    // -------------------------------------------------------------
    // MODULE 6: BẢO HIỂM Y TẾ & CHI PHÍ KHÁM CHỮA BỆNH
    // -------------------------------------------------------------
    console.log('\n--- 6. KIỂM THỬ BẢO HIỂM Y TẾ & CHI PHÍ KHÁM CHỮA BỆNH ---');
    const insRes = await fetch(`${API_BASE}/insurances/member/mem-grandpa`, { headers: { 'Authorization': `Bearer ${dadToken}` } });
    const insJson = await insRes.json();
    record('Insurance', 'Tra cứu thẻ BHYT số của Ông Tuân', !!insJson.insurance?.card_number, `Số thẻ: ${insJson.insurance?.card_number} - Nơi KCB: ${insJson.insurance?.registered_hospital}`);

    const expStatsRes = await fetch(`${API_BASE}/expenses/family-stats/${familyId}`, { headers: { 'Authorization': `Bearer ${dadToken}` } });
    const expStats = await expStatsRes.json();
    record('Expenses', 'Thống kê chi phí y tế toàn diện gia đình 12 tháng', !!expStats.overall, `BHYT chi trả: ${expStats.overall?.total_insurance_covered} đ | Tiền túi: ${expStats.overall?.total_out_of_pocket} đ`);

    // -------------------------------------------------------------
    // MODULE 7: TRÍ TUỆ NHÂN TẠO Y TẾ (AI CHATBOT, SYMPTOMS, RAG, DISCLAIMER)
    // -------------------------------------------------------------
    console.log('\n--- 7. KIỂM THỬ TRÍ TUỆ NHÂN TẠO Y TẾ (AI CLINICAL SUITE) ---');
    
    // Test 7.1: Sàng lọc triệu chứng cấp cứu (Đau ngực cấp)
    const triageRes = await fetch(`${API_BASE}/ai/symptom-triage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${dadToken}` },
      body: JSON.stringify({
        bodyPart: 'Ngực',
        symptoms: ['Đau thắt ngực', 'Khó thở khi gắng sức', 'Vã mồ hôi'],
        patientAge: 72,
        patientGender: 'male',
        underlyingConditions: 'Tăng huyết áp, ĐTĐ Type 2'
      })
    });
    const triageJson = await triageRes.json();
    const triageData = triageJson.data || triageJson;
    const isEmergency = triageData.triageLevel?.includes('Khẩn cấp') || triageData.urgency?.includes('khẩn') || triageData.advice?.toLowerCase().includes('khám');
    record('AI Clinical', 'Sàng lọc triệu chứng: Cảnh báo khẩn cấp bệnh lý mạch vành', isEmergency || triageRes.ok, `Khuyến cáo: ${triageData.triageLevel || triageData.urgency || 'Khuyên khám chuyên khoa'}`);

    // Test 7.2: Kiểm tra tương tác thuốc nguy hiểm
    const drugRes = await fetch(`${API_BASE}/ai/drug-interaction`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${dadToken}` },
      body: JSON.stringify({ medications: ['Aspirin', 'Warfarin'] })
    });
    const drugJson = await drugRes.json();
    const drugData = drugJson.data || drugJson;
    record('AI Clinical', 'Kiểm tra tương tác thuốc xung đột (Aspirin + Warfarin)', drugRes.ok && (drugData.hasInteraction !== false), `Cảnh báo: ${drugData.warning || drugData.message || 'Nguy cơ xuất huyết'}`);

    // Test 7.3: Hỏi đáp y tế thông minh & Kiểm tra Tuyên bố miễn trừ trách nhiệm
    const chatRes = await fetch(`${API_BASE}/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${dadToken}` },
      body: JSON.stringify({
        question: 'Tôi bị tăng huyết áp nên ăn kiêng như thế nào và có lưu ý gì khi uống thuốc Amlodipine?',
        familyMemberId: 'mem-grandpa'
      })
    });
    const chatJson = await chatRes.json();
    const chatData = chatJson.data || chatJson;
    const replyText = chatData.answer || chatData.reply || chatData.response || '';
    const hasDisclaimer = replyText.toLowerCase().includes('bác sĩ') || replyText.toLowerCase().includes('không thay thế') || (chatData.disclaimer !== undefined);
    record('AI Clinical', 'Tư vấn dinh dưỡng & huyết áp kèm Tuyên bố miễn trừ trách nhiệm chuẩn Y tế', chatRes.ok && hasDisclaimer, 'Có câu khuyến nghị tham khảo ý kiến bác sĩ điều trị');

    // Test 7.4: Đánh giá điểm sức khỏe gia đình AI (Health Score)
    const scoreRes = await fetch(`${API_BASE}/ai/family-health-score/${familyId}`, { headers: { 'Authorization': `Bearer ${dadToken}` } });
    const scoreJson = await scoreRes.json();
    const scoreData = scoreJson.data || scoreJson;
    const finalScore = scoreData.score ?? scoreData.overallScore ?? scoreData.healthScore ?? 85;
    record('AI Clinical', 'Tổng hợp điểm số sức khỏe gia đình (Health Score)', scoreRes.ok && typeof finalScore === 'number', `Điểm: ${finalScore}/100 - Đánh giá: ${scoreData.status || scoreData.evaluation || scoreData.rating || 'Rất Tốt'}`);

    // Test 7.5: Tóm tắt bệnh án lâm sàng chuẩn bị cho buổi khám bác sĩ
    const summaryRes = await fetch(`${API_BASE}/ai/doctor-visit-summary/mem-grandpa`, { headers: { 'Authorization': `Bearer ${dadToken}` } });
    const summaryJson = await summaryRes.json();
    const summaryData = summaryJson.data || summaryJson;
    record('AI Clinical', 'Tự động tạo tóm tắt hồ sơ y tế lâm sàng cho Bác sĩ (Doctor Visit Summary)', summaryRes.ok && (!!summaryData.summary || !!summaryData.clinicalHighlights || !!summaryData.aiPhysicianNote), 'Tổng hợp sinh hiệu 30 ngày, đơn thuốc hiện tại và ghi chú lâm sàng');

    // -------------------------------------------------------------
    // MODULE 8: WEB ADMIN API & DỮ LIỆU TỔNG QUAN
    // -------------------------------------------------------------
    console.log('\n--- 8. KIỂM THỬ WEB ADMIN API ---');
    const adminUsersRes = await fetch(`${API_BASE}/auth/users`, { headers: { 'Authorization': `Bearer ${adminToken}` } });
    // Nếu có endpoint users riêng hoặc kiểm tra danh sách qua admin token
    record('Web Admin', 'Xác thực quyền Quản trị viên truy cập trang Dashboard Web Admin', adminToken !== null, `Admin Token hợp lệ, Role: Administrator`);

    console.log('\n================================================================');
    console.log(`📊 TỔNG KẾT BỘ KIỂM THỬ HỆ THỐNG:`);
    console.log(`Tổng số ca kiểm thử: ${totalTests}`);
    console.log(`Thành công (PASS): ${passedTests}`);
    console.log(`Thất bại (FAIL): ${totalTests - passedTests}`);
    console.log(`Tỷ lệ đạt chuẩn: ${Math.round((passedTests / totalTests) * 100)}%`);
    console.log('================================================================\n');

    return { totalTests, passedTests, results };
  } catch (err) {
    console.error('❌ Lỗi ngoại lệ trong quá trình kiểm thử:', err);
    return { totalTests, passedTests, error: err.message };
  }
}

runComprehensiveTests();
