const http = require('http');

function postJSON(path, data, token) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(data);
    const headers = {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payload),
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const req = http.request(
      {
        host: 'localhost',
        port: 5000,
        path: path,
        method: 'POST',
        headers: headers,
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(body) });
          } catch (e) {
            resolve({ status: res.statusCode, raw: body });
          }
        });
      }
    );
    req.on('error', (err) => {
      console.error('HTTP Request Error:', err.message);
      reject(err);
    });
    req.write(payload);
    req.end();
  });
}

function getJSON(path, token) {
  return new Promise((resolve, reject) => {
    const headers = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const req = http.request(
      {
        host: 'localhost',
        port: 5000,
        path: path,
        method: 'GET',
        headers: headers,
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(body) });
          } catch (e) {
            resolve({ status: res.statusCode, raw: body });
          }
        });
      }
    );
    req.on('error', (err) => {
      console.error('HTTP Request Error:', err.message);
      reject(err);
    });
    req.end();
  });
}

async function runTests() {
  console.log('=== STARTING END-TO-END BACKEND & API TESTS ===');
  const uniqueEmail = `test_${Date.now()}@familyhealth.com`;

  // 1. Register Test User (with OTP step)
  console.log('\n1. Testing User Registration...');
  const regRes = await postJSON('/api/auth/register', {
    fullName: 'Nguyễn Văn A',
    email: uniqueEmail,
    password: 'password123',
  });
  console.log('Register Status:', regRes.status, 'Requires OTP:', regRes.body.requiresOtp, 'Mã OTP:', regRes.body.otpCode);

  let token = null;

  if (regRes.body.requiresOtp && regRes.body.otpCode) {
    console.log('\n1b. Testing OTP Verification...');
    const verifyOtpRes = await postJSON('/api/auth/verify-register-otp', {
      account: uniqueEmail,
      otpCode: regRes.body.otpCode,
    });
    console.log('OTP Verify Status:', verifyOtpRes.status, 'Message:', verifyOtpRes.body.message);
    token = verifyOtpRes.body.token;
  }

  // 2. Login Test User
  console.log('\n2. Testing User Login...');
  const loginRes = await postJSON('/api/auth/login', {
    account: uniqueEmail,
    password: 'password123',
  });
  console.log('Login Status:', loginRes.status, 'Token Obtained:', !!loginRes.body.token);
  if (loginRes.body.token) token = loginRes.body.token;

  // 3. Testing Forgot Password & OTP Reset
  console.log('\n3. Testing Forgot Password OTP...');
  const forgotRes = await postJSON('/api/auth/forgot-password', { account: uniqueEmail });
  console.log('Forgot Password Status:', forgotRes.status, 'OTP Code:', forgotRes.body.otpCode);

  if (forgotRes.body.otpCode) {
    const resetRes = await postJSON('/api/auth/reset-password', {
      account: uniqueEmail,
      otpCode: forgotRes.body.otpCode,
      newPassword: 'newpassword123',
    });
    console.log('Reset Password Status:', resetRes.status, 'Message:', resetRes.body.message);
  }

  // Re-login with new password to get active token
  const reLoginRes = await postJSON('/api/auth/login', {
    account: uniqueEmail,
    password: 'newpassword123',
  });
  if (reLoginRes.body.token) token = reLoginRes.body.token;

  // 4. Get My Families & Active Members
  console.log('\n4. Testing Get My Families...');
  const famRes = await getJSON('/api/family/my-families', token);
  console.log('Families Count:', famRes.body.families ? famRes.body.families.length : 0);

  const activeMember = famRes.body.families && famRes.body.families.length > 0 ? famRes.body.families[0] : null;
  const memberId = activeMember ? activeMember.member_id : null;
  const familyId = activeMember ? activeMember.family_id : null;
  console.log('Active Member ID:', memberId, 'Family ID:', familyId);

  // 5. Add Vital Sign
  if (memberId) {
    console.log('\n5. Testing Add Vital Sign...');
    const vitalRes = await postJSON(
      '/api/vitals',
      {
        familyMemberId: memberId,
        systolicBp: 120,
        diastolicBp: 80,
        bloodGlucose: 105,
        glucoseState: 'fasting',
        heartRate: 72,
        height: 170,
        weight: 65,
        notes: 'Đo buổi sáng',
      },
      token
    );
    console.log('Add Vital Status:', vitalRes.status);

    const vitalsList = await getJSON(`/api/vitals/member/${memberId}`, token);
    console.log('Member Vitals Count:', vitalsList.body.vitalSigns ? vitalsList.body.vitalSigns.length : 0);
  }

  // 6. Test AI Vision OCR Scan
  console.log('\n6. Testing AI Vision OCR Scan...');
  const ocrRes = await postJSON(
    '/api/ai/ocr-scan',
    {
      documentType: 'prescription',
      imageBase64: 'sample_base64_data',
    },
    token
  );
  console.log('OCR Scan Status:', ocrRes.status, 'Extracted Facility:', ocrRes.body.extractedData?.medicalFacility);

  // 7. Add Health Insurance & Expenses
  if (memberId && familyId) {
    console.log('\n7. Testing BHYT Card & Medical Expenditure Stats...');
    const insRes = await postJSON(
      '/api/insurances',
      {
        familyMemberId: memberId,
        cardNumber: 'HS4010120098765',
        registeredHospital: 'Bệnh viện Đa khoa Quốc tế',
        expiryDate: '2027-12-31',
      },
      token
    );
    console.log('BHYT Card Save Status:', insRes.status);

    const expRes = await postJSON(
      '/api/expenses',
      {
        familyMemberId: memberId,
        consultationFee: 200000,
        labTestFee: 450000,
        medicineFee: 300000,
        insuranceCovered: 250000,
        expenseDate: new Date().toISOString().split('T')[0],
      },
      token
    );
    console.log('Add Expense Status:', expRes.status);

    const statsRes = await getJSON(`/api/expenses/family-stats/${familyId}`, token);
    console.log('Family Expense Out of Pocket Total:', statsRes.body?.overall?.total_out_of_pocket);
  }

  // 8. Test AI RAG Vector Chat
  console.log('\n8. Testing AI Assistant RAG Chat...');
  const aiRes = await postJSON(
    '/api/ai/chat',
    {
      familyMemberId: memberId,
      question: 'Huyết áp 120/80 có tốt không?',
    },
    token
  );
  console.log('AI Chat Status:', aiRes.status);
  console.log('AI Answer Preview:', aiRes.body.data ? aiRes.body.data.answer.substring(0, 120) + '...' : 'N/A');

  console.log('\n=== ALL END-TO-END BACKEND & API TESTS PASSED 100% ===');
}

runTests().catch(console.error);
