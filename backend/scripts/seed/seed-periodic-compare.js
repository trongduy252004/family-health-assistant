/**
 * Bổ sung dữ liệu khám định kỳ và xét nghiệm cho các thành viên demo còn thiếu,
 * để màn "Đối chiếu kết quả khám định kỳ" có ít nhất 3 lần khám cùng bộ chỉ số mà so sánh xu hướng.
 *
 *  - Đào Trọng Duy: khám sức khoẻ định kỳ 3 lần, men gan, mỡ máu, acid uric tăng dần, cân nặng tăng.
 *  - Đào Quỳnh Anh: khám sức khoẻ học sinh 3 lần, thiếu sắt, thiếu vitamin D rồi hồi phục, hen dị ứng.
 *  - Nguyễn Thị Len: thêm 2 lần xét nghiệm canxi, vitamin D trước và sau 6 tháng bổ sung.
 *
 * Chạy lại nhiều lần không bị trùng (xoá bản cũ theo thành viên + nơi khám + lý do khám rồi thêm mới).
 * Gỡ dữ liệu này:  node scripts/seed/seed-periodic-compare.js --remove
 *
 * Chạy:  cd backend && npm run seed:compare
 */

const { Client } = require('pg');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '..', '..', '.env') });

const VN_OFFSET = 7 * 3600000;
const vnDate = (daysOffset) => {
  const nowVn = new Date(Date.now() + VN_OFFSET);
  return new Date(Date.UTC(nowVn.getUTCFullYear(), nowVn.getUTCMonth(), nowVn.getUTCDate() + daysOffset))
    .toISOString()
    .slice(0, 10);
};

// Cờ Cao/Thấp theo khoảng tham chiếu, cùng quy tắc với backend
function labFlag(value, ref) {
  const v = Number(String(value).replace(',', '.'));
  if (!Number.isFinite(v) || !ref) return null;
  const r = String(ref).replace(/,/g, '.').replace(/\s+/g, '');
  let m = r.match(/^(-?\d+(?:\.\d+)?)[-–~](-?\d+(?:\.\d+)?)/);
  if (m) return v < Number(m[1]) ? 'low' : v > Number(m[2]) ? 'high' : 'normal';
  m = r.match(/^(?:<|≤|<=)(-?\d+(?:\.\d+)?)/);
  if (m) return v > Number(m[1]) ? 'high' : 'normal';
  m = r.match(/^(?:>|≥|>=)(-?\d+(?:\.\d+)?)/);
  if (m) return v < Number(m[1]) ? 'low' : 'normal';
  return null;
}

/**
 * Mỗi chuỗi: cùng một bộ xét nghiệm qua 3 mốc (d = số ngày trước hôm nay).
 * labs: [tên, [giá trị mốc 1, mốc 2, mốc 3], đơn vị, khoảng tham chiếu]
 */
const SERIES = [
  {
    member: 'Đào Trọng Duy',
    by: 'trongduysv7@gmail.com',
    fac: 'Phòng khám Đa khoa Medic Hòa Hảo',
    dept: 'Khoa Khám sức khỏe',
    doc: 'BS.CKI Lê Minh Quân',
    type: 'periodic_exam',
    visits: [
      { d: 540, reason: 'Khám sức khỏe định kỳ đầu năm học', diag: 'Sức khỏe loại I', icd: 'Z00.0',
        concl: 'Các chỉ số trong giới hạn bình thường. Duy trì vận động 150 phút mỗi tuần.',
        vitals: { systolicBp: 118, diastolicBp: 76, pulse: 72, weight: 68 } },
      { d: 360, reason: 'Khám sức khỏe định kỳ hằng năm', diag: 'Tăng men gan nhẹ, thừa cân', icd: 'R74.0',
        concl: 'ALT tăng nhẹ, cân nặng tăng 4 kg. Hạn chế đồ chiên rán, nước ngọt; tái kiểm tra sau 12 tháng.',
        vitals: { systolicBp: 122, diastolicBp: 78, pulse: 75, weight: 72 } },
      { d: 20, reason: 'Khám sức khỏe định kỳ hằng năm 2026', diag: 'Gan nhiễm mỡ độ 1, rối loạn lipid máu, tăng acid uric', icd: 'K76.0',
        concl: 'Men gan, mỡ máu và acid uric tiếp tục tăng so với 2 lần trước. Giảm 5 kg trong 6 tháng, hạn chế bia rượu và nội tạng, tái khám sau 6 tháng.',
        vitals: { systolicBp: 128, diastolicBp: 82, pulse: 78, weight: 76 }, fu: 180 },
    ],
    labs: [
      ['Glucose (đói)', ['4.9', '5.2', '5.6'], 'mmol/L', '3.9 - 6.4'],
      ['Cholesterol toàn phần', ['4.6', '5.1', '5.6'], 'mmol/L', '< 5.2'],
      ['LDL-C', ['2.7', '3.2', '3.7'], 'mmol/L', '< 3.4'],
      ['HDL-C', ['1.3', '1.2', '1.0'], 'mmol/L', '> 1.0'],
      ['Triglyceride', ['1.2', '1.6', '2.1'], 'mmol/L', '< 1.7'],
      ['AST (GOT)', ['26', '33', '42'], 'U/L', '< 40'],
      ['ALT (GPT)', ['30', '44', '58'], 'U/L', '< 40'],
      ['Acid uric', ['362', '405', '452'], 'µmol/L', '200 - 420'],
      ['Hemoglobin (HGB)', ['152', '150', '151'], 'g/L', '130 - 170'],
      ['Bạch cầu ái toan (EOS)', ['5.8', '6.6', '7.4'], '%', '0 - 7'],
    ],
  },
  {
    member: 'Đào Quỳnh Anh',
    by: 'me.tam@familyhealth.vn',
    fac: 'Bệnh viện Nhi Đồng 2',
    dept: 'Phòng khám Dinh dưỡng - Hô hấp',
    doc: 'BS.CKII Tạ Minh Châu',
    type: 'periodic_exam',
    visits: [
      { d: 545, reason: 'Khám sức khỏe học sinh định kỳ', diag: 'Hen phế quản kiểm soát tốt, thể trạng bình thường', icd: 'J45.0',
        concl: 'Phát triển bình thường. Duy trì thuốc dự phòng hen, ăn đủ thịt cá, rau xanh.',
        vitals: { systolicBp: 105, diastolicBp: 68, pulse: 88, weight: 44, spo2: 98 } },
      { d: 365, reason: 'Khám sức khỏe học sinh định kỳ, mệt mỏi khi học thể dục', diag: 'Thiếu máu thiếu sắt nhẹ, thiếu vitamin D, hen kiểm soát một phần', icd: 'D50.9',
        concl: 'Hemoglobin, ferritin và vitamin D giảm; IgE tăng. Bổ sung sắt 3 tháng, vitamin D3 1000 IU mỗi ngày, tái khám sau 12 tháng.',
        vitals: { systolicBp: 108, diastolicBp: 70, pulse: 92, weight: 46.5, spo2: 96 } },
      { d: 30, reason: 'Khám sức khỏe học sinh định kỳ năm 2026', diag: 'Hết thiếu máu, vitamin D bình thường, hen kiểm soát tốt', icd: 'Z00.1',
        concl: 'Các chỉ số đã cải thiện rõ so với năm trước. Ngưng bổ sung sắt, duy trì vitamin D mùa mưa, tiếp tục theo dõi hen.',
        vitals: { systolicBp: 110, diastolicBp: 70, pulse: 84, weight: 48, spo2: 98 }, fu: 335 },
    ],
    labs: [
      ['Hemoglobin (HGB)', ['122', '112', '126'], 'g/L', '120 - 150'],
      ['Hồng cầu (RBC)', ['4.3', '4.0', '4.4'], 'T/L', '3.8 - 5.0'],
      ['MCV', ['82', '76', '84'], 'fL', '80 - 100'],
      ['Ferritin', ['22', '11', '34'], 'ng/mL', '15 - 150'],
      ['Vitamin D (25-OH)', ['26', '19', '35'], 'ng/mL', '30 - 100'],
      ['Bạch cầu ái toan (EOS)', ['6.5', '8.2', '5.4'], '%', '0 - 7'],
      ['IgE toàn phần', ['210', '380', '190'], 'IU/mL', '< 100'],
    ],
  },
  {
    member: 'Nguyễn Thị Len',
    by: 'me.tam@familyhealth.vn',
    fac: 'Bệnh viện Nhân dân 115',
    dept: 'Khoa Nội cơ xương khớp',
    doc: 'BS. Lưu Hoàng Yến',
    type: 'lab_test',
    // Mốc giữa đã có sẵn (xét nghiệm canxi 6 tháng trước), chỉ thêm mốc trước và mốc sau
    visits: [
      { d: 345, reason: 'Xét nghiệm định kỳ canxi, vitamin D và đường huyết', diag: 'Thiếu vitamin D, nguy cơ loãng xương', icd: 'E55.9',
        concl: 'Vitamin D thấp, canxi giảm nhẹ. Hẹn đo mật độ xương, tăng sữa và tắm nắng sáng.',
        vitals: { systolicBp: 136, diastolicBp: 84, pulse: 76, weight: 52 } },
      null,
      { d: 15, reason: 'Tái kiểm tra canxi, vitamin D sau 6 tháng bổ sung', diag: 'Loãng xương đang điều trị, vitamin D đã về bình thường', icd: 'M81.0',
        concl: 'Canxi và vitamin D cải thiện sau bổ sung Calci D3. Tiếp tục điều trị, đo lại mật độ xương sau 12 tháng.',
        vitals: { systolicBp: 130, diastolicBp: 80, pulse: 74, weight: 51.5 }, fu: 180 },
    ],
    labs: [
      ['Canxi toàn phần', ['2.08', null, '2.26'], 'mmol/L', '2.15 - 2.55'],
      ['Vitamin D (25-OH)', ['15', null, '32'], 'ng/mL', '30 - 100'],
      ['Creatinin', ['75', null, '80'], 'µmol/L', '44 - 80'],
      ['Glucose (đói)', ['6.1', null, '5.8'], 'mmol/L', '3.9 - 6.4'],
    ],
  },
];

async function main() {
  const remove = process.argv.includes('--remove');
  const client = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  await client.connect();

  const fam = (await client.query(`SELECT id FROM families WHERE invite_code = 'FH8888'`)).rows[0];
  if (!fam) throw new Error('Chưa có gia đình demo FH8888. Hãy chạy trước: npm run seed');
  const members = (await client.query(`SELECT id, display_name FROM family_members WHERE family_id = $1`, [fam.id])).rows;
  const M = Object.fromEntries(members.map((m) => [m.display_name, m.id]));
  const users = (await client.query(`SELECT id, email FROM users WHERE email = ANY($1)`, [SERIES.map((s) => s.by)])).rows;
  const U = Object.fromEntries(users.map((u) => [u.email, u.id]));

  await client.query('BEGIN');
  try {
    let recCount = 0;
    let labCount = 0;
    for (const s of SERIES) {
      const memberId = M[s.member];
      if (!memberId) throw new Error(`Thiếu thành viên "${s.member}" trong gia đình demo.`);
      for (let i = 0; i < s.visits.length; i++) {
        const v = s.visits[i];
        if (!v) continue;
        // Xoá bản cũ của đúng lần khám này để chạy lại không bị trùng (lab_results xoá theo ON DELETE CASCADE)
        await client.query(
          `DELETE FROM medical_records WHERE family_member_id = $1 AND medical_facility = $2 AND reason_for_visit = $3`,
          [memberId, s.fac, v.reason]
        );
        if (remove) continue;
        const date = vnDate(-v.d);
        const rec = (
          await client.query(
            `INSERT INTO medical_records (family_member_id, recorded_by, medical_facility, record_type, reason_for_visit,
                                          preliminary_diagnosis, doctor_conclusion, examination_date,
                                          department, doctor_name, icd_code, follow_up_date, details)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
            [memberId, U[s.by] || null, s.fac, s.type, v.reason, v.diag, v.concl, date, s.dept, s.doc, v.icd,
             v.fu ? vnDate(-v.d + v.fu) : null, JSON.stringify({ visitVitals: v.vitals })]
          )
        ).rows[0];
        recCount++;
        let order = 0;
        for (const [name, values, unit, ref] of s.labs) {
          const value = values[i];
          if (value === null || value === undefined) continue;
          await client.query(
            `INSERT INTO lab_results (medical_record_id, test_name, result_value, unit, reference_range, flag, sort_order)
             VALUES ($1,$2,$3,$4,$5,$6,$7)`,
            [rec.id, name, value, unit, ref, labFlag(value, ref), order++]
          );
          labCount++;
        }
      }
    }
    await client.query('COMMIT');
    console.log(remove ? '🗑️  Đã gỡ dữ liệu khám định kỳ bổ sung.' : `✅ Đã thêm ${recCount} lần khám và ${labCount} chỉ số xét nghiệm.`);
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    await client.end();
  }
}

main().catch((e) => {
  console.error('❌', e.message);
  process.exit(1);
});
