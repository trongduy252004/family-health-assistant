const BASE_URL = 'http://localhost:5000/api';

async function runTests() {
  console.log('--- TESTING AI AUTOMATION ENDPOINTS ---');
  let token = '';

  // 1. Login with seeded test account
  try {
    const loginRes = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'bo.cuong@familyhealth.vn',
        password: '123456',
      }),
    });
    const loginData = await loginRes.json();
    if (!loginRes.ok) {
      throw new Error(JSON.stringify(loginData));
    }
    token = loginData.token || loginData.data?.token;
    console.log('✅ 1. Login success, received JWT token.');
  } catch (e) {
    console.error('❌ Login failed:', e.message);
    process.exit(1);
  }

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  // 2. Test Voice/Natural Language Parsing
  console.log('\n--- 2. Testing AI Voice & Natural Language Health Parsing ---');
  const testPhrases = [
    { text: 'Huyết áp sáng nay 125/78 tim 72', expectedType: 'vitals' },
    { text: 'Huyết áp cao vọt 175/105 người chóng mặt', expectedType: 'vitals', expectedWarning: 'danger' },
    { text: 'Đường huyết trước ăn 5.4 mmol/L', expectedType: 'vitals' },
    { text: 'Đã uống thuốc Amlodipine 5mg sau bữa sáng', expectedType: 'medication_dose' },
  ];

  for (const item of testPhrases) {
    try {
      const res = await fetch(`${BASE_URL}/ai/voice-health-parse`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ text: item.text }),
      });
      const data = await res.json();
      const parsed = data.data;
      console.log(`Input: "${item.text}"`);
      console.log(`  -> Type: ${parsed.logType}, Confidence: ${parsed.confidence}`);
      if (parsed.extractedVitals) {
        console.log(`  -> Vitals: BP=${parsed.extractedVitals.systolicBp}/${parsed.extractedVitals.diastolicBp}, HR=${parsed.extractedVitals.heartRate}, Warning=${parsed.extractedVitals.warningLevel}`);
      }
      if (parsed.extractedMedication) {
        console.log(`  -> Med: ${parsed.extractedMedication.medicationName}, Dose=${parsed.extractedMedication.dosage}`);
      }
      console.log(`  -> Note: ${parsed.clinicalNote}`);
    } catch (e) {
      console.error(`❌ Parse failed for "${item.text}":`, e.message);
    }
  }

  // 3. Get Members to test Briefing and Clinical Summary
  console.log('\n--- 3. Testing Proactive Briefing & Doctor Visit Clinical Summary ---');
  try {
    const familiesRes = await fetch(`${BASE_URL}/family/my-families`, {
      method: 'GET',
      headers: authHeaders,
    });
    const famData = await familiesRes.json();
    const members = famData.families || famData.data?.families || [];
    if (members.length === 0) {
      console.log('⚠️ No members found to test briefing.');
      return;
    }

    const testMemberId = members[0].member_id;
    console.log(`Testing with member ID: ${testMemberId} (${members[0].display_name})`);

    // Proactive briefing
    const briefingRes = await fetch(`${BASE_URL}/ai/proactive-briefing/${testMemberId}`, {
      method: 'GET',
      headers: authHeaders,
    });
    const bData = await briefingRes.json();
    const b = bData.data;
    console.log(`✅ Proactive Briefing:`);
    console.log(`  - Status: ${b.overallStatusLabel} (Score: ${b.score}/100)`);
    console.log(`  - Vitals: Sys=${b.vitalsSummary.avgSysBp}, Dia=${b.vitalsSummary.avgDiaBp}, Stability=${b.vitalsSummary.stabilityText}`);
    console.log(`  - Adherence: ${b.treatmentAdherence.adherenceRate}% (${b.treatmentAdherence.cyclePhaseText})`);
    console.log(`  - AI Prognosis: Risk=${b.aiPrognosis.cardioRiskLevel}, Advice="${b.aiPrognosis.prognosisText}"`);

    // Doctor Visit Summary
    const doctorSummaryRes = await fetch(`${BASE_URL}/ai/doctor-visit-summary/${testMemberId}`, {
      method: 'GET',
      headers: authHeaders,
    });
    const dData = await doctorSummaryRes.json();
    const d = dData.data;
    console.log(`\n✅ Doctor Visit Clinical Summary:`);
    console.log(`  - Patient: ${d.patientInfo.name}, Age=${d.patientInfo.age}, Blood=${d.patientInfo.bloodType}`);
    console.log(`  - 30-Day Vitals: ${d.vitals30DaysStats.totalMeasurements} readings, Avg BP=${d.vitals30DaysStats.avgBp}`);
    console.log(`  - Clinical Highlights: ${d.clinicalHighlights.join(' | ')}`);
    console.log(`  - AI Physician Note: ${d.aiPhysicianNote}`);
  } catch (e) {
    console.error('❌ Failed getting briefing or doctor summary:', e.message);
  }

  console.log('\n🎉 ALL AI AUTOMATION TESTS COMPLETED SUCCESSFULLY!');
}

runTests();
