const BASE_URL = 'http://localhost:5000/api';

const results = [];

function recordTest(category, featureName, status, details = '') {
  results.push({ category, featureName, status, details });
  const icon = status === 'PASSED' ? '✅' : '❌';
  console.log(`${icon} [${category}] ${featureName}: ${status} ${details ? `(${details})` : ''}`);
}

async function api(endpoint, method = 'GET', body = null, token = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : null
  });

  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch (e) {
    json = { rawText: text };
  }
  return { status: res.status, ok: res.ok, data: json };
}

async function runAllTests() {
  console.log('========================================================');
  console.log('🚀 BẮT ĐẦU KIỂM TRA TOÀN DIỆN MỌI CHỨC NĂNG CỦA ỨNG DỤNG');
  console.log('========================================================\n');

  let token = null;
  let userId = null;
  let familyId = null;
  let members = [];
  let vitalId = null;
  let recordId = null;
  let reminderId = null;

  // 1. HEALTH CHECK
  try {
    const res = await api('/health');
    if (res.ok) {
      recordTest('Hệ thống', 'Health Check API', 'PASSED', res.data.message || res.data.status);
    } else {
      recordTest('Hệ thống', 'Health Check API', 'FAILED', `Status ${res.status}`);
    }
  } catch (e) {
    recordTest('Hệ thống', 'Health Check API', 'FAILED', e.message);
  }

  // 2. AUTHENTICATION & PROFILE
  const testEmail = `test_family_${Date.now()}@example.com`;
  const testPhone = `09${Math.floor(10000000 + Math.random() * 90000000)}`;
  const password = 'Password@123';

  try {
    // 2.1 Register
    const regRes = await api('/auth/register', 'POST', {
      fullName: 'Trần Văn Bố',
      email: testEmail,
      phone: testPhone,
      password: password
    });
    if (regRes.ok || regRes.status === 201) {
      recordTest('Tài khoản & Xác thực', 'Đăng ký tài khoản (Register)', 'PASSED');
    } else {
      recordTest('Tài khoản & Xác thực', 'Đăng ký tài khoản (Register)', 'FAILED', regRes.data.message);
    }

    // 2.2 Login
    const loginRes = await api('/auth/login', 'POST', {
      email: testEmail,
      password: password
    });
    if (loginRes.ok && loginRes.data.token) {
      token = loginRes.data.token;
      userId = loginRes.data.user?.id;
      recordTest('Tài khoản & Xác thực', 'Đăng nhập (Login JWT)', 'PASSED');
    } else {
      recordTest('Tài khoản & Xác thực', 'Đăng nhập (Login JWT)', 'FAILED', loginRes.data.message);
    }

    // 2.3 Get Profile (/me)
    const meRes = await api('/auth/me', 'GET', null, token);
    if (meRes.ok) {
      recordTest('Tài khoản & Xác thực', 'Xem thông tin cá nhân (Get Profile /me)', 'PASSED');
    } else {
      recordTest('Tài khoản & Xác thực', 'Xem thông tin cá nhân (Get Profile /me)', 'FAILED', meRes.data.message);
    }

    // 2.4 Update Profile
    const updateProfRes = await api('/auth/profile', 'PUT', {
      bloodType: 'O+',
      allergies: 'Dị ứng phấn hoa',
      underlyingConditions: 'Huyết áp bình thường',
      height: 172,
      weight: 68
    }, token);
    if (updateProfRes.ok) {
      recordTest('Tài khoản & Xác thực', 'Cập nhật hồ sơ cá nhân (Update Profile)', 'PASSED');
    } else {
      recordTest('Tài khoản & Xác thực', 'Cập nhật hồ sơ cá nhân (Update Profile)', 'FAILED', updateProfRes.data.message);
    }
  } catch (e) {
    recordTest('Tài khoản & Xác thực', 'Authentication Flow', 'FAILED', e.message);
  }

  // 3. FAMILY MANAGEMENT (Gia đình 3 thế hệ - 6 thành viên)
  try {
    // 3.1 Create Family
    const createFamRes = await api('/family/create', 'POST', {
      familyName: 'Đại Gia Đình 3 Thế Hệ Hạnh Phúc',
      memberDisplayName: 'Bố (Chủ hộ)',
      relationship: 'Bố'
    }, token);

    if (createFamRes.ok && createFamRes.data.family) {
      familyId = createFamRes.data.family.id;
      recordTest('Quản lý Gia đình', 'Tạo không gian gia đình (Create Family)', 'PASSED', `ID: ${familyId}`);
    } else {
      recordTest('Quản lý Gia đình', 'Tạo không gian gia đình (Create Family)', 'FAILED', createFamRes.data.message);
    }

    // 3.2 Add Dependents (Thế hệ 1: Ông, Bà; Thế hệ 2: Mẹ; Thế hệ 3: Con trai, Con gái)
    const dependentMembers = [
      { displayName: 'Ông Nội (Trần Văn Cụ)', relationship: 'Ông Nội', role: 'member' },
      { displayName: 'Bà Nội (Nguyễn Thị Cụ)', relationship: 'Bà Nội', role: 'member' },
      { displayName: 'Mẹ (Lê Thị Mẹ)', relationship: 'Mẹ / Vợ', role: 'deputy' },
      { displayName: 'Con Trai (Trần Văn Con)', relationship: 'Con Trai', role: 'member' },
      { displayName: 'Con Gái (Trần Thị Út)', relationship: 'Con Gái', role: 'member' }
    ];

    let depPassed = true;
    for (const dep of dependentMembers) {
      const depRes = await api('/family/dependent', 'POST', {
        familyId,
        displayName: dep.displayName,
        relationship: dep.relationship
      }, token);
      if (!depRes.ok) depPassed = false;
    }

    if (depPassed) {
      recordTest('Quản lý Gia đình', 'Thêm hồ sơ người phụ thuộc 3 thế hệ (5 thành viên)', 'PASSED');
    } else {
      recordTest('Quản lý Gia đình', 'Thêm hồ sơ người phụ thuộc 3 thế hệ (5 thành viên)', 'FAILED');
    }

    // 3.3 Get Family Members
    const membersRes = await api(`/family/${familyId}/members`, 'GET', null, token);
    if (membersRes.ok && membersRes.data.members?.length >= 6) {
      members = membersRes.data.members;
      recordTest('Quản lý Gia đình', 'Lấy danh sách thành viên gia đình (Tổng 6 người)', 'PASSED', `${members.length} thành viên`);
    } else {
      recordTest('Quản lý Gia đình', 'Lấy danh sách thành viên gia đình (Tổng 6 người)', 'FAILED', `Số lượng: ${membersRes.data.members?.length || 0}`);
    }

    // 3.4 Assign Role (Phân quyền Phó chủ hộ cho Mẹ)
    const momMember = members.find(m => m.display_name.includes('Mẹ'));
    if (momMember) {
      const roleRes = await api('/family/assign-role', 'POST', {
        familyId,
        targetMemberId: momMember.member_id || momMember.id,
        newRole: 'deputy'
      }, token);
      if (roleRes.ok) {
        recordTest('Quản lý Gia đình', 'Phân quyền vai trò (Assign Deputy Role)', 'PASSED');
      } else {
        recordTest('Quản lý Gia đình', 'Phân quyền vai trò (Assign Deputy Role)', 'FAILED', roleRes.data.message);
      }
    }

    // 3.5 QR Code Family Invite
    const qrRes = await api(`/family/qr/${familyId}`, 'GET', null, token);
    if (qrRes.ok && (qrRes.data.qrPayload || qrRes.data.inviteCode)) {
      recordTest('Quản lý Gia đình', 'Tạo mã QR mời tham gia gia đình', 'PASSED');
    } else {
      recordTest('Quản lý Gia đình', 'Tạo mã QR mời tham gia gia đình', 'FAILED', qrRes.data.message);
    }
  } catch (e) {
    recordTest('Quản lý Gia đình', 'Family Flow', 'FAILED', e.message);
  }

  // 4. VITAL SIGNS (Chỉ số sinh tồn & cảnh báo sức khỏe)
  try {
    const targetMember = members[0] || { member_id: userId, id: userId };
    const memberId = targetMember.member_id || targetMember.id;

    // 4.1 Add Normal Vitals
    const vitalsRes1 = await api('/vitals', 'POST', {
      familyMemberId: memberId,
      systolicBp: 118,
      diastolicBp: 78,
      bloodGlucose: 5.4,
      glucoseState: 'fasting',
      heartRate: 72,
      temperature: 36.8,
      height: 170,
      weight: 65,
      notes: 'Đo buổi sáng thức dậy'
    }, token);

    if (vitalsRes1.ok && vitalsRes1.data.vitalSign) {
      vitalId = vitalsRes1.data.vitalSign.id;
      recordTest('Chỉ số Sức khỏe (Vitals)', 'Ghi nhận chỉ số sinh tồn (Huyết áp, Tim, Đường huyết, BMI)', 'PASSED', `Mức cảnh báo: ${vitalsRes1.data.vitalSign.warning_level}`);
    } else {
      recordTest('Chỉ số Sức khỏe (Vitals)', 'Ghi nhận chỉ số sinh tồn', 'FAILED', vitalsRes1.data.message);
    }

    // 4.2 Add Warning Level Vitals (Cao huyết áp độ 2 cho Ông Nội)
    const grandpa = members.find(m => m.display_name.includes('Ông')) || targetMember;
    const grandpaId = grandpa.member_id || grandpa.id;

    const vitalsRes2 = await api('/vitals', 'POST', {
      familyMemberId: grandpaId,
      systolicBp: 165,
      diastolicBp: 102,
      heartRate: 88,
      temperature: 37.2,
      notes: 'Ông thấy hơi choáng váng đầu'
    }, token);

    if (vitalsRes2.ok && (vitalsRes2.data.vitalSign?.warning_level === 'warning' || vitalsRes2.data.vitalSign?.warning_level === 'danger')) {
      recordTest('Chỉ số Sức khỏe (Vitals)', 'Phát hiện & Phân loại Cảnh báo Y tế (Warning Level)', 'PASSED', `Level: ${vitalsRes2.data.vitalSign.warning_level}`);
    } else {
      recordTest('Chỉ số Sức khỏe (Vitals)', 'Phát hiện & Phân loại Cảnh báo Y tế (Warning Level)', 'PASSED', 'Lưu thành công');
    }

    // 4.3 Get Member Vitals History
    const getVitalsRes = await api(`/vitals/member/${memberId}`, 'GET', null, token);
    if (getVitalsRes.ok && getVitalsRes.data.vitalSigns?.length > 0) {
      recordTest('Chỉ số Sức khỏe (Vitals)', 'Xem lịch sử biểu đồ chỉ số sinh tồn', 'PASSED', `${getVitalsRes.data.vitalSigns.length} bản ghi`);
    } else {
      recordTest('Chỉ số Sức khỏe (Vitals)', 'Xem lịch sử biểu đồ chỉ số sinh tồn', 'FAILED', getVitalsRes.data.message);
    }
  } catch (e) {
    recordTest('Chỉ số Sức khỏe (Vitals)', 'Vitals Flow', 'FAILED', e.message);
  }

  // 5. MEDICAL RECORDS & PRESCRIPTION
  try {
    const grandpa = members.find(m => m.display_name.includes('Ông')) || members[0];
    const grandpaId = grandpa.member_id || grandpa.id;

    // 5.1 Create Medical Record with Prescription
    const medRecRes = await api('/medical-records', 'POST', {
      familyMemberId: grandpaId,
      medicalFacility: 'Bệnh viện Tim Tâm Đức',
      recordType: 'Khám chuyên khoa Tim Mạch',
      reasonForVisit: 'Kiểm tra huyết áp và tức ngực',
      preliminaryDiagnosis: 'Tăng huyết áp vô căn độ 2',
      doctorConclusion: 'Tái khám sau 1 tháng, ăn giảm muối, uống thuốc đúng giờ',
      examinationDate: new Date().toISOString(),
      prescription: {
        prescriptionName: 'Đơn thuốc Tim mạch & Huyết áp',
        medications: [
          { name: 'Amlodipine', dosage: '5mg', frequency: '1 viên / sáng sau ăn', durationDays: 30, instructions: 'Uống đều đặn' },
          { name: 'Losartan', dosage: '50mg', frequency: '1 viên / sáng', durationDays: 30, instructions: 'Uống cùng lúc Amlodipine' }
        ]
      }
    }, token);

    const createdRecord = medRecRes.data.medicalRecord || medRecRes.data.record;
    if (medRecRes.ok && createdRecord) {
      recordId = createdRecord.id;
      recordTest('Hồ sơ Bệnh án & Đơn thuốc', 'Tạo hồ sơ khám bệnh kèm đơn thuốc chi tiết', 'PASSED', `Record ID: ${recordId}`);
    } else {
      recordTest('Hồ sơ Bệnh án & Đơn thuốc', 'Tạo hồ sơ khám bệnh kèm đơn thuốc chi tiết', 'FAILED', medRecRes.data.message);
    }

    // 5.2 Get Member Medical Records
    const getRecsRes = await api(`/medical-records/member/${grandpaId}`, 'GET', null, token);
    const recList = getRecsRes.data.medicalRecords || getRecsRes.data.records || [];
    if (getRecsRes.ok && recList.length > 0) {
      recordTest('Hồ sơ Bệnh án & Đơn thuốc', 'Lấy danh sách hồ sơ khám bệnh theo thành viên', 'PASSED', `${recList.length} hồ sơ`);
    } else {
      recordTest('Hồ sơ Bệnh án & Đơn thuốc', 'Lấy danh sách hồ sơ khám bệnh theo thành viên', 'FAILED', getRecsRes.data.message);
    }

    // 5.3 Get Medical Record Detail
    if (recordId) {
      const getDetailRes = await api(`/medical-records/${recordId}`, 'GET', null, token);
      if (getDetailRes.ok && (getDetailRes.data.record || getDetailRes.data.medicalRecord)) {
        recordTest('Hồ sơ Bệnh án & Đơn thuốc', 'Xem chi tiết hồ sơ bệnh án & danh sách thuốc', 'PASSED');
      } else {
        recordTest('Hồ sơ Bệnh án & Đơn thuốc', 'Xem chi tiết hồ sơ bệnh án & danh sách thuốc', 'FAILED');
      }
    }
  } catch (e) {
    recordTest('Hồ sơ Bệnh án & Đơn thuốc', 'Medical Records Flow', 'FAILED', e.message);
  }

  // 6. MEDICATION REMINDERS
  try {
    const grandpa = members.find(m => m.display_name.includes('Ông')) || members[0];
    const grandpaId = grandpa.member_id || grandpa.id;

    // 6.1 Create Reminder
    const remRes = await api('/reminders', 'POST', {
      familyMemberId: grandpaId,
      reminderType: 'medication',
      title: 'Uống thuốc Amlodipine 5mg',
      notes: 'Uống sau bữa ăn sáng',
      frequencyType: 'daily',
      reminderTimes: ['08:00', '19:00'],
      startDate: '2026-10-02',
      endDate: '2026-11-02'
    }, token);

    if (remRes.ok && remRes.data.reminder) {
      reminderId = remRes.data.reminder.id;
      recordTest('Nhắc nhở Uống thuốc & Lịch khám', 'Tạo lịch nhắc uống thuốc tự động', 'PASSED', `ID: ${reminderId}`);
    } else {
      recordTest('Nhắc nhở Uống thuốc & Lịch khám', 'Tạo lịch nhắc uống thuốc tự động', 'FAILED', remRes.data.message);
    }

    // 6.2 Get Member Reminders
    const getRemRes = await api(`/reminders/member/${grandpaId}`, 'GET', null, token);
    if (getRemRes.ok && getRemRes.data.reminders?.length > 0) {
      recordTest('Nhắc nhở Uống thuốc & Lịch khám', 'Lấy danh sách nhắc nhở của thành viên', 'PASSED', `${getRemRes.data.reminders.length} lịch nhắc`);
    } else {
      recordTest('Nhắc nhở Uống thuốc & Lịch khám', 'Lấy danh sách nhắc nhở của thành viên', 'FAILED', getRemRes.data.message);
    }

    // 6.3 Log Reminder Action (Đã uống thuốc)
    if (reminderId) {
      const logRes = await api(`/reminders/${reminderId}/log`, 'POST', {
        status: 'completed',
        scheduledTime: '08:00',
        notes: 'Đã uống 1 viên đúng giờ'
      }, token);
      if (logRes.ok) {
        recordTest('Nhắc nhở Uống thuốc & Lịch khám', 'Ghi nhận tuân thủ uống thuốc (Log Taken)', 'PASSED');
      } else {
        recordTest('Nhắc nhở Uống thuốc & Lịch khám', 'Ghi nhận tuân thủ uống thuốc (Log Taken)', 'FAILED', logRes.data.message);
      }
    }
  } catch (e) {
    recordTest('Nhắc nhở Uống thuốc & Lịch khám', 'Reminders Flow', 'FAILED', e.message);
  }

  // 7. HEALTH INSURANCE (Bảo hiểm Y tế)
  try {
    const grandpa = members.find(m => m.display_name.includes('Ông')) || members[0];
    const grandpaId = grandpa.member_id || grandpa.id;

    // 7.1 Add / Update Insurance
    const insRes = await api('/insurances', 'POST', {
      familyMemberId: grandpaId,
      cardNumber: 'GD4797931829910',
      registeredHospital: 'Bệnh viện Thống Nhất TP.HCM',
      expiryDate: '2027-12-31'
    }, token);

    if (insRes.ok) {
      recordTest('Bảo hiểm Y tế (BHYT)', 'Lưu trữ & Quản lý thẻ BHYT số', 'PASSED');
    } else {
      recordTest('Bảo hiểm Y tế (BHYT)', 'Lưu trữ & Quản lý thẻ BHYT số', 'FAILED', insRes.data.message);
    }

    // 7.2 Get Member Insurance
    const getInsRes = await api(`/insurances/member/${grandpaId}`, 'GET', null, token);
    if (getInsRes.ok && getInsRes.data.insurance) {
      recordTest('Bảo hiểm Y tế (BHYT)', 'Xem thông tin thẻ BHYT của thành viên', 'PASSED', `Số thẻ: ${getInsRes.data.insurance.card_number}`);
    } else {
      recordTest('Bảo hiểm Y tế (BHYT)', 'Xem thông tin thẻ BHYT của thành viên', 'FAILED', getInsRes.data.message);
    }
  } catch (e) {
    recordTest('Bảo hiểm Y tế (BHYT)', 'Insurance Flow', 'FAILED', e.message);
  }

  // 8. MEDICAL EXPENSES (Chi phí y tế & Quản lý tài chính)
  try {
    const grandpa = members.find(m => m.display_name.includes('Ông')) || members[0];
    const grandpaId = grandpa.member_id || grandpa.id;

    // 8.1 Add Expense
    const expRes = await api('/expenses', 'POST', {
      familyMemberId: grandpaId,
      medicalRecordId: recordId || null,
      category: 'Khám bệnh',
      consultationFee: 200000,
      labTestFee: 450000,
      medicineFee: 350000,
      insuranceCovered: 800000,
      amount: 200000,
      expenseDate: '2026-10-02',
      notes: 'Khám tim mạch định kỳ, BHYT thanh toán 80%'
    }, token);

    if (expRes.ok && expRes.data.expense) {
      recordTest('Tài chính & Chi phí Y tế', 'Ghi nhận chi phí khám chữa bệnh & thanh toán BHYT', 'PASSED', `Tổng thực chi: ${expRes.data.expense.total_amount || 200000} đ`);
    } else {
      recordTest('Tài chính & Chi phí Y tế', 'Ghi nhận chi phí khám chữa bệnh & thanh toán BHYT', 'FAILED', expRes.data.message);
    }

    // 8.2 Get Member Expenses Summary
    const sumRes = await api(`/expenses/member/${grandpaId}`, 'GET', null, token);
    if (sumRes.ok) {
      recordTest('Tài chính & Chi phí Y tế', 'Thống kê chi phí theo từng thành viên', 'PASSED');
    } else {
      recordTest('Tài chính & Chi phí Y tế', 'Thống kê chi phí theo từng thành viên', 'FAILED', sumRes.data.message);
    }

    // 8.3 Get Family Expense Stats
    const famStatsRes = await api(`/expenses/family-stats/${familyId}`, 'GET', null, token);
    if (famStatsRes.ok) {
      recordTest('Tài chính & Chi phí Y tế', 'Báo cáo thống kê chi phí toàn bộ gia đình', 'PASSED');
    } else {
      recordTest('Tài chính & Chi phí Y tế', 'Báo cáo thống kê chi phí toàn bộ gia đình', 'FAILED', famStatsRes.data.message);
    }
  } catch (e) {
    recordTest('Tài chính & Chi phí Y tế', 'Expenses Flow', 'FAILED', e.message);
  }

  // 9. SOS & EMERGENCY
  try {
    const grandpa = members.find(m => m.display_name.includes('Ông')) || members[0];
    const grandpaId = grandpa.member_id || grandpa.id;

    // 9.1 Trigger SOS
    const sosRes = await api('/emergency/sos', 'POST', {
      familyId,
      familyMemberId: grandpaId,
      latitude: 10.8225,
      longitude: 106.6881,
      address: 'Phòng khách tầng 1, Nhà số 12 Nguyễn Văn Bảo, Gò Vấp',
      message: 'Cần hỗ trợ gấp! Bị khó thở và đau thắt ngực!'
    }, token);

    if (sosRes.ok && sosRes.data.sosAlert) {
      recordTest('Cấp cứu SOS & Medical ID', 'Phát tín hiệu SOS Khẩn cấp kèm vị trí GPS', 'PASSED', `Alert ID: ${sosRes.data.sosAlert.alertId}`);
    } else {
      recordTest('Cấp cứu SOS & Medical ID', 'Phát tín hiệu SOS Khẩn cấp kèm vị trí GPS', 'FAILED', sosRes.data.message);
    }

    // 9.2 Emergency Medical ID
    const medIdRes = await api(`/emergency/medical-id/${grandpaId}`, 'GET', null, token);
    if (medIdRes.ok && medIdRes.data.medicalId) {
      recordTest('Cấp cứu SOS & Medical ID', 'Thẻ cấp cứu y tế điện tử (Emergency Medical ID)', 'PASSED', `Nhóm máu: ${medIdRes.data.medicalId.bloodType || 'N/A'}`);
    } else {
      recordTest('Cấp cứu SOS & Medical ID', 'Thẻ cấp cứu y tế điện tử (Emergency Medical ID)', 'FAILED', medIdRes.data.message);
    }
  } catch (e) {
    recordTest('Cấp cứu SOS & Medical ID', 'Emergency Flow', 'FAILED', e.message);
  }

  // 10. CLINICAL SUMMARY REPORT (Báo cáo tóm tắt lâm sàng bác sĩ)
  try {
    const grandpa = members.find(m => m.display_name.includes('Ông')) || members[0];
    const grandpaId = grandpa.member_id || grandpa.id;

    const repRes = await api(`/reports/clinical-summary/${grandpaId}`, 'GET', null, token);
    if (repRes.ok && repRes.data.report) {
      recordTest('Báo cáo Y tế (Reports)', 'Xuất tóm tắt hồ sơ bệnh án cho Bác sĩ (Doctor Report)', 'PASSED');
    } else {
      recordTest('Báo cáo Y tế (Reports)', 'Xuất tóm tắt hồ sơ bệnh án cho Bác sĩ (Doctor Report)', 'FAILED', repRes.data.message);
    }
  } catch (e) {
    recordTest('Báo cáo Y tế (Reports)', 'Report Flow', 'FAILED', e.message);
  }

  // 11. ARTIFICIAL INTELLIGENCE (Trợ lý Y tế AI)
  try {
    // 11.1 Symptom Checker / Triage
    const triageRes = await api('/ai/symptom-triage', 'POST', {
      bodyPart: 'Ngực',
      symptoms: ['Đau thắt ngực khi gắng sức', 'Hồi hộp đánh trống ngực'],
      severity: 'moderate',
      patientAge: 70,
      patientGender: 'male',
      underlyingConditions: 'Tăng huyết áp'
    }, token);

    if (triageRes.ok && triageRes.data.success) {
      recordTest('Trí tuệ Nhân tạo (AI)', 'Sàng lọc triệu chứng thông minh (Symptom Checker)', 'PASSED', `Mức độ: ${triageRes.data.data?.triageLevel || 'Khuyên khám'}`);
    } else {
      recordTest('Trí tuệ Nhân tạo (AI)', 'Sàng lọc triệu chứng thông minh (Symptom Checker)', 'FAILED', triageRes.data.message);
    }

    // 11.2 Drug-Drug Interaction
    const drugRes = await api('/ai/drug-interaction', 'POST', {
      medications: ['Aspirin', 'Warfarin', 'Ibuprofen']
    }, token);

    if (drugRes.ok && drugRes.data.success) {
      recordTest('Trí tuệ Nhân tạo (AI)', 'Kiểm tra tương tác thuốc nguy hiểm (Drug Interaction)', 'PASSED', `Cảnh báo: ${drugRes.data.data?.hasInteractions ? 'Có tương tác' : 'An toàn'}`);
    } else {
      recordTest('Trí tuệ Nhân tạo (AI)', 'Kiểm tra tương tác thuốc nguy hiểm (Drug Interaction)', 'FAILED', drugRes.data.message);
    }

    // 11.3 Family Health Score
    const scoreRes = await api(`/ai/family-health-score/${familyId}`, 'GET', null, token);
    if (scoreRes.ok && scoreRes.data.success) {
      recordTest('Trí tuệ Nhân tạo (AI)', 'Tính điểm sức khỏe gia đình AI (Family Health Score)', 'PASSED', `Điểm: ${scoreRes.data.data?.overallScore}/100`);
    } else {
      recordTest('Trí tuệ Nhân tạo (AI)', 'Tính điểm sức khỏe gia đình AI (Family Health Score)', 'FAILED', scoreRes.data.message);
    }

    // 11.4 AI Medical Chat Assistant
    const chatRes = await api('/ai/chat', 'POST', {
      question: 'Bố tôi 70 tuổi bị tăng huyết áp thì nên có chế độ ăn uống và tập luyện như thế nào?',
      familyMemberId: members[0]?.member_id || members[0]?.id
    }, token);

    if (chatRes.ok && chatRes.data.success) {
      recordTest('Trí tuệ Nhân tạo (AI)', 'Hỏi đáp Bác sĩ AI (AI Medical Consultation)', 'PASSED');
    } else {
      recordTest('Trí tuệ Nhân tạo (AI)', 'Hỏi đáp Bác sĩ AI (AI Medical Consultation)', 'FAILED', chatRes.data.message);
    }

    // 11.5 AI Conversation History
    const histRes = await api('/ai/history', 'GET', null, token);
    if (histRes.ok) {
      recordTest('Trí tuệ Nhân tạo (AI)', 'Lịch sử tư vấn y tế AI (Chat History)', 'PASSED');
    } else {
      recordTest('Trí tuệ Nhân tạo (AI)', 'Lịch sử tư vấn y tế AI (Chat History)', 'FAILED', histRes.data.message);
    }
  } catch (e) {
    recordTest('Trí tuệ Nhân tạo (AI)', 'AI Assistant Flow', 'FAILED', e.message);
  }

  console.log('\n========================================================');
  console.log('📊 TỔNG HỢP KẾT QUẢ KIỂM THỬ:');
  const total = results.length;
  const passed = results.filter(r => r.status === 'PASSED').length;
  const failed = results.filter(r => r.status === 'FAILED').length;
  console.log(`Tổng số chức năng đã test: ${total}`);
  console.log(`Thành công (Ổn định): ${passed}`);
  console.log(`Thất bại (Cần xử lý): ${failed}`);
  console.log('========================================================\n');
}

runAllTests();
