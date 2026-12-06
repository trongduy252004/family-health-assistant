/**
 * Tách một lần đo nhiều chỉ số thành các bản ghi riêng, mỗi bản ghi chỉ một loại chỉ số,
 * giống cách người dùng nhập trên ứng dụng (mỗi lần chọn một loại: huyết áp, nhịp tim,
 * đường huyết, SpO2, nhiệt độ, cân nặng, chiều cao).
 *
 * Mức cảnh báo tính theo cùng quy tắc với backend/src/utils/healthCalculator.ts.
 */

const MINUTE = 60 * 1000;

// Cùng ngưỡng với assessVitalWarningLevel ở backend, áp dụng cho từng loại chỉ số
function levelOf(kind, v) {
  if (kind === 'bp') {
    if (v.sys >= 180 || v.dia >= 120) return 'danger';
    if (v.sys >= 130 || v.dia >= 80) return 'warning';
    return 'normal';
  }
  if (kind === 'glu') {
    const g = v.glu >= 35 ? v.glu / 18 : v.glu;
    if (v.state === 'fasting') {
      if (g >= 7.0 || g < 3.0) return 'danger';
      if (g >= 5.7 || g < 3.9) return 'warning';
    } else {
      if (g >= 11.1 || g < 3.0) return 'danger';
      if (g >= 7.8 || g < 3.9) return 'warning';
    }
    return 'normal';
  }
  if (kind === 'hr') {
    if (v.hr > 130 || v.hr < 48) return 'danger';
    if (v.hr > 100 || v.hr < 60) return 'warning';
    return 'normal';
  }
  if (kind === 'spo2') {
    if (v.spo2 < 90) return 'danger';
    if (v.spo2 <= 94) return 'warning';
    return 'normal';
  }
  if (kind === 'temp') {
    if (v.temp >= 39.5 || v.temp < 35.0) return 'danger';
    if (v.temp >= 38.0 || v.temp <= 35.5) return 'warning';
    return 'normal';
  }
  return 'normal';
}

const has = (x) => x !== undefined && x !== null && x !== '';

/**
 * @param v  { sys, dia, hr, glu, state, temp, spo2, weight, height }
 * @param at thời điểm đo của lần đo gốc; các chỉ số sau cách nhau 2 phút
 * @param opts.includeHeight có ghi chiều cao hay không (chỉ ghi khi chiều cao thay đổi)
 * @returns mảng bản ghi { at, cols, level }, cols là tên cột trong bảng vital_signs
 */
function splitVital(v, at, opts = {}) {
  const out = [];
  const add = (kind, cols) => out.push({ at: new Date(at.getTime() + out.length * 2 * MINUTE), cols, level: levelOf(kind, v) });
  if (has(v.sys) && has(v.dia)) add('bp', { systolic_bp: v.sys, diastolic_bp: v.dia });
  if (has(v.hr)) add('hr', { heart_rate: v.hr });
  if (has(v.glu)) add('glu', { blood_glucose: v.glu, glucose_state: v.state || 'random' });
  if (has(v.spo2)) add('spo2', { spo2: v.spo2 });
  if (has(v.temp)) add('temp', { temperature: v.temp });
  if (has(v.weight)) add('weight', { weight: v.weight });
  if (has(v.height) && opts.includeHeight !== false) add('height', { height: v.height });
  return out;
}

/** Ghi các bản ghi một loại chỉ số; trả về danh sách id vừa tạo */
async function insertSplitVital(client, { mem, rec, note, at, v, includeHeight }) {
  const ids = [];
  for (const row of splitVital(v, at, { includeHeight })) {
    const cols = Object.keys(row.cols);
    const names = ['family_member_id', 'recorded_by', ...cols, 'warning_level', 'notes', 'measured_at'];
    const values = [mem, rec, ...cols.map((c) => row.cols[c]), row.level, String(note || '').slice(0, 255), row.at];
    const res = await client.query(
      `INSERT INTO vital_signs (${names.join(', ')}) VALUES (${names.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`,
      values
    );
    ids.push(res.rows[0].id);
  }
  return ids;
}

module.exports = { splitVital, insertSplitVital, levelOf };
