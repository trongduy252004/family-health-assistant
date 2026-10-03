const BASE_URL = 'http://localhost:5000/api';
let token = '';
let familyId = '';
let members = [];

async function apiCall(endpoint, method = 'GET', body = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : null
  });
  
  const text = await res.text();
  try {
    const json = JSON.parse(text);
    if (!res.ok) throw new Error(json.message || 'API Error');
    return json;
  } catch (e) {
    if (!res.ok) throw new Error(text);
    return text;
  }
}

async function run() {
  try {
    console.log('1. Registering main user (Dad)...');
    const userEmail = `dad_${Date.now()}@test.com`;
    await apiCall('/auth/register', 'POST', {
      fullName: 'Trần Văn Bố',
      email: userEmail,
      phone: `09${Math.floor(10000000 + Math.random() * 90000000)}`,
      password: 'password123'
    });

    console.log('2. Logging in...');
    const loginRes = await apiCall('/auth/login', 'POST', {
      email: userEmail,
      password: 'password123'
    });
    token = loginRes.token;

    console.log('3. Creating family...');
    const familyRes = await apiCall('/family/create', 'POST', {
      familyName: 'Gia đình 3 thế hệ',
      memberDisplayName: 'Bố (Chủ hộ)',
      relationship: 'Bố'
    });
    familyId = familyRes.family.id;
    console.log(`Family created. ID: ${familyId}`);

    console.log('4. Adding family members...');
    const dependents = [
      { familyId, displayName: 'Ông Nội', relationship: 'Ông' },
      { familyId, displayName: 'Bà Nội', relationship: 'Bà' },
      { familyId, displayName: 'Mẹ', relationship: 'Mẹ' },
      { familyId, displayName: 'Con Trai', relationship: 'Con Trai' },
      { familyId, displayName: 'Con Gái', relationship: 'Con Gái' }
    ];

    for (const dep of dependents) {
      await apiCall('/family/dependent', 'POST', dep);
    }
    
    // fetch members
    const familyDetails = await apiCall(`/family/${familyId}/members`);
    members = familyDetails.members;
    console.log(`Members created. Total: ${members.length}`);

    console.log('5. Adding sample medical records and vitals...');
    for (const member of members) {
      // Add Vitals
      await apiCall('/vitals', 'POST', {
        familyMemberId: member.member_id,
        systolicBp: 120,
        diastolicBp: 80,
        heartRate: 75,
        temperature: 37,
        weight: 60,
        height: 170
      });

      // Add Medical Record
      await apiCall('/medical-records', 'POST', {
        familyMemberId: member.member_id,
        medicalFacility: 'Bệnh viện Đa khoa',
        recordType: 'Khám tổng quát',
        reasonForVisit: 'Khám sức khỏe định kỳ',
        preliminaryDiagnosis: 'Sức khỏe bình thường',
        examinationDate: new Date().toISOString()
      });
    }

    console.log('✅ ALL TESTS PASSED! Sample data created successfully.');

  } catch (error) {
    console.error('❌ TEST FAILED:', error.message);
  }
}

run();
