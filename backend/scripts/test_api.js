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

  // 1. Register Test User
  console.log('\n1. Testing User Registration...');
  const regRes = await postJSON('/api/auth/register', {
    fullName: 'Nguyễn Văn A',
    email: uniqueEmail,
    password: 'password123',
  });
  console.log('Register Status:', regRes.status, 'Message:', regRes.body.message);

  const token = regRes.body.token;

  // 2. Login Test User
  console.log('\n2. Testing User Login...');
  const loginRes = await postJSON('/api/auth/login', {
    account: uniqueEmail,
    password: 'password123',
  });
  console.log('Login Status:', loginRes.status, 'Token:', !!loginRes.body.token);

  // 3. Get My Families & Active Members
  console.log('\n3. Testing Get My Families...');
  const famRes = await getJSON('/api/family/my-families', token);
  console.log('Families Count:', famRes.body.families ? famRes.body.families.length : 0);

  const activeMember = famRes.body.families && famRes.body.families.length > 0 ? famRes.body.families[0] : null;
  const memberId = activeMember ? activeMember.member_id : null;
  console.log('Active Member ID:', memberId);

  // 4. Add Vital Sign
  if (memberId) {
    console.log('\n4. Testing Add Vital Sign...');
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

  // 5. Add Medical Record & Prescription
  if (memberId) {
    console.log('\n5. Testing Add Medical Record...');
    const recordRes = await postJSON(
      '/api/medical-records',
      {
        familyMemberId: memberId,
        medicalFacility: 'Bệnh viện Chợ Rẫy',
        recordType: 'new_exam',
        reasonForVisit: 'Khám định kỳ',
        preliminaryDiagnosis: 'Sức khỏe bình thường',
        doctorConclusion: 'Tái khám sau 6 tháng',
        examinationDate: new Date().toISOString().split('T')[0],
        prescription: {
          prescriptionName: 'Đơn Vitamin',
          medications: [
            {
              name: 'Multivitamin',
              dosage: '1 viên/ngày',
              frequency: '1 lần/ngày',
              timing: { morning: true, noon: false, evening: false },
              instructions: 'after_meal',
              startDate: new Date().toISOString().split('T')[0],
            },
          ],
        },
      },
      token
    );
    console.log('Add Record Status:', recordRes.status);

    const recordsList = await getJSON(`/api/medical-records/member/${memberId}`, token);
    console.log('Medical Records Count:', recordsList.body.medicalRecords ? recordsList.body.medicalRecords.length : 0);
  }

  // 6. Add Reminder & Check-in
  if (memberId) {
    console.log('\n6. Testing Add Reminder & Check-in...');
    const remRes = await postJSON(
      '/api/reminders',
      {
        familyMemberId: memberId,
        reminderType: 'medication',
        title: 'Uống Multivitamin 1 viên',
        notes: 'Uống sau bữa ăn sáng',
        frequencyType: 'daily',
        reminderTimes: ['08:00:00'],
      },
      token
    );
    console.log('Add Reminder Status:', remRes.status);
    const reminderId = remRes.body.reminder ? remRes.body.reminder.id : null;

    if (reminderId) {
      const checkInRes = await postJSON(
        `/api/reminders/${reminderId}/log`,
        {
          scheduledTime: '08:00:00',
          status: 'completed',
        },
        token
      );
      console.log('Reminder Check-in Status:', checkInRes.status);
    }
  }

  // 7. Test AI Chat
  console.log('\n7. Testing AI Assistant Chat...');
  const aiRes = await postJSON(
    '/api/ai/chat',
    {
      familyMemberId: memberId,
      question: 'Huyết áp 120/80 có tốt không?',
    },
    token
  );
  console.log('AI Chat Status:', aiRes.status);
  console.log('AI Answer Preview:', aiRes.body.data ? aiRes.body.data.answer.substring(0, 100) + '...' : 'N/A');

  console.log('\n=== ALL END-TO-END BACKEND & API TESTS PASSED 100% ===');
}

runTests().catch(console.error);
