import { pool } from '../config/db';
import { DbRow, toNumber } from './base';
import type { FamilyMember } from './FamilyMember';
import type { User } from './User';

export type GlucoseState = 'fasting' | 'after_meal' | 'random';
export type WarningLevel = 'normal' | 'warning' | 'danger';
export type VitalType = 'blood_pressure' | 'heart_rate' | 'blood_glucose' | 'spo2' | 'temperature' | 'weight' | 'height' | 'other';

export type VitalSignInput = {
  familyMemberId: string;
  vitalType?: VitalType;
  systolicBp?: number | null;
  diastolicBp?: number | null;
  bloodGlucose?: number | null;
  glucoseState?: GlucoseState | null;
  heartRate?: number | null;
  temperature?: number | null;
  spo2?: number | null;
  height?: number | null;
  weight?: number | null;
  customVitalName?: string | null;
  customVitalValue?: string | null;
  notes?: string | null;
  measuredAt?: string | null;
};

type Measurements = Pick<
  VitalSignInput,
  'systolicBp' | 'diastolicBp' | 'bloodGlucose' | 'glucoseState' | 'heartRate' | 'temperature' | 'spo2' | 'height' | 'weight' | 'customVitalName' | 'customVitalValue'
>;

/** Giới hạn hợp lệ của từng chỉ số (khớp ràng buộc chk_vital_sign_ranges trong CSDL). */
const LIMITS: Array<{ key: keyof Measurements; label: string; min: number; max: number; unit: string }> = [
  { key: 'systolicBp', label: 'Huyết áp tâm thu', min: 40, max: 300, unit: 'mmHg' },
  { key: 'diastolicBp', label: 'Huyết áp tâm trương', min: 20, max: 200, unit: 'mmHg' },
  { key: 'heartRate', label: 'Nhịp tim', min: 20, max: 300, unit: 'lần/phút' },
  { key: 'temperature', label: 'Nhiệt độ', min: 25, max: 45, unit: '°C' },
  { key: 'spo2', label: 'SpO2', min: 0, max: 100, unit: '%' },
  { key: 'height', label: 'Chiều cao', min: 30, max: 300, unit: 'cm' },
  { key: 'weight', label: 'Cân nặng', min: 0.5, max: 500, unit: 'kg' },
  // Ô nhập trên app ghi mg/dL; giá trị < 35 được hiểu là mmol/L
  { key: 'bloodGlucose', label: 'Đường huyết', min: 0.5, max: 600, unit: 'mg/dL' },
];

/** Chỉ số được giữ lại khi sửa một bản ghi thuộc loại đó (các chỉ số khác bị xoá để tránh lẫn dữ liệu cũ). */
const FIELDS_BY_TYPE: Record<VitalType, Array<keyof Measurements>> = {
  blood_pressure: ['systolicBp', 'diastolicBp', 'heartRate'],
  heart_rate: ['heartRate'],
  blood_glucose: ['bloodGlucose', 'glucoseState'],
  spo2: ['spo2'],
  temperature: ['temperature'],
  weight: ['weight'],
  height: ['height'],
  other: ['customVitalName', 'customVitalValue'],
};

const MEASUREMENT_KEYS = Object.values(FIELDS_BY_TYPE).flat();
const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;

const present = (value: unknown) => value !== undefined && value !== null && value !== '';

/** Một lần đo chỉ số sinh hiệu. */
export class VitalSign {
  private id: string;
  private familyMemberId: string;
  private familyMember: FamilyMember | null;
  private recordedBy: string | null;
  private recorder: User | null;
  private systolicBp: number | null;
  private diastolicBp: number | null;
  private bloodGlucose: number | null;
  private glucoseState: GlucoseState | null;
  private heartRate: number | null;
  private temperature: number | null;
  private spo2: number | null;
  private height: number | null;
  private weight: number | null;
  private bmi: number | null;
  private customVitalName: string | null;
  private customVitalValue: string | null;
  private warningLevel: WarningLevel;
  private notes: string | null;
  private measuredAt: Date;
  private recorderName: string | null;

  constructor(row: DbRow) {
    this.id = row.id;
    this.familyMemberId = row.family_member_id;
    this.familyMember = row.family_member ?? null;
    this.recordedBy = row.recorded_by ?? null;
    this.recorder = row.recorder ?? null;
    this.systolicBp = toNumber(row.systolic_bp);
    this.diastolicBp = toNumber(row.diastolic_bp);
    this.bloodGlucose = toNumber(row.blood_glucose);
    this.glucoseState = row.glucose_state ?? null;
    this.heartRate = toNumber(row.heart_rate);
    this.temperature = toNumber(row.temperature);
    this.spo2 = toNumber(row.spo2);
    this.height = toNumber(row.height);
    this.weight = toNumber(row.weight);
    this.bmi = toNumber(row.bmi);
    this.customVitalName = row.custom_vital_name ?? null;
    this.customVitalValue = row.custom_vital_value ?? null;
    this.warningLevel = row.warning_level || 'normal';
    this.notes = row.notes ?? null;
    this.measuredAt = row.measured_at;
    this.recorderName = row.recorder_name ?? null;
  }

  getFamilyMemberId(): string {
    return this.familyMemberId;
  }

  getFamilyMember(): FamilyMember | null {
    return this.familyMember;
  }

  setFamilyMember(member: FamilyMember | null): void {
    this.familyMember = member;
  }

  getRecorder(): User | null {
    return this.recorder;
  }

  setRecorder(recorder: User | null): void {
    this.recorder = recorder;
  }

  toJSON() {
    const { familyMember, recorder, ...data } = this;
    return data;
  }

  /** Kiểm tra giá trị nhập; trả về thông báo lỗi hoặc null nếu hợp lệ. */
  static validate(input: Partial<VitalSignInput>): string | null {
    if (input.measuredAt && new Date(input.measuredAt).getTime() > Date.now() + FUTURE_TOLERANCE_MS) {
      return 'Không thể ghi nhận chỉ số sinh hiệu vào thời gian trong tương lai.';
    }
    for (const limit of LIMITS) {
      const raw = input[limit.key];
      if (!present(raw)) continue;
      const value = Number(raw);
      if (!Number.isFinite(value)) return `${limit.label} phải là số.`;
      if (value < limit.min || value > limit.max) return `${limit.label} phải trong khoảng ${limit.min} - ${limit.max} ${limit.unit}.`;
    }
    if (present(input.systolicBp) && present(input.diastolicBp) && Number(input.diastolicBp) >= Number(input.systolicBp)) {
      return 'Huyết áp tâm trương phải nhỏ hơn huyết áp tâm thu.';
    }
    return null;
  }

  static calculateBmi(heightCm?: number | null, weightKg?: number | null): number | null {
    if (!heightCm || !weightKg || heightCm <= 0 || weightKg <= 0) return null;
    const heightM = heightCm / 100;
    return Number((weightKg / (heightM * heightM)).toFixed(2));
  }

  /** Mức cảnh báo theo AHA (huyết áp), ADA (đường huyết), nhịp tim, SpO2 và thân nhiệt. */
  static assessWarningLevel(m: Measurements): WarningLevel {
    let level: WarningLevel = 'normal';
    const warn = () => {
      level = 'warning';
    };

    if (m.systolicBp && m.diastolicBp) {
      if (m.systolicBp >= 180 || m.diastolicBp >= 120) return 'danger';
      if (m.systolicBp >= 130 || m.diastolicBp >= 80) warn();
    }
    if (m.bloodGlucose) {
      const glucose = m.bloodGlucose >= 35 ? m.bloodGlucose / 18 : m.bloodGlucose; // quy về mmol/L
      const [warnHigh, dangerHigh] = m.glucoseState === 'fasting' ? [5.7, 7.0] : [7.8, 11.1];
      if (glucose >= dangerHigh || glucose < 3.0) return 'danger';
      if (glucose >= warnHigh || glucose < 3.9) warn();
    }
    if (m.heartRate) {
      if (m.heartRate > 130 || m.heartRate < 48) return 'danger';
      if (m.heartRate > 100 || m.heartRate < 60) warn();
    }
    if (present(m.spo2)) {
      if (m.spo2! < 90) return 'danger';
      if (m.spo2! <= 94) warn();
    }
    if (present(m.temperature)) {
      if (m.temperature! >= 39.5 || m.temperature! < 35.0) return 'danger';
      if (m.temperature! >= 38.0 || m.temperature! <= 35.5) warn();
    }
    return level;
  }

  /** Chuẩn hoá số đo; khi biết loại chỉ số thì chỉ giữ các trường của loại đó. */
  private static measurements(input: Partial<VitalSignInput>): Measurements {
    const keep = input.vitalType ? FIELDS_BY_TYPE[input.vitalType] : MEASUREMENT_KEYS;
    const out: Record<string, unknown> = {};
    for (const key of MEASUREMENT_KEYS) {
      const value = input[key];
      const isText = key === 'glucoseState' || key === 'customVitalName' || key === 'customVitalValue';
      out[key] = keep.includes(key) && present(value) ? (isText ? String(value) : Number(value)) : null;
    }
    return out as Measurements;
  }

  private static values(m: Measurements) {
    return [
      m.systolicBp,
      m.diastolicBp,
      m.bloodGlucose,
      m.glucoseState,
      m.heartRate,
      m.temperature,
      m.height,
      m.weight,
      VitalSign.calculateBmi(m.height, m.weight),
      m.spo2,
      VitalSign.assessWarningLevel(m),
      m.customVitalName,
      m.customVitalValue,
    ];
  }

  // ---------------------------------------------------------------------------
  // Truy vấn và ghi dữ liệu
  // ---------------------------------------------------------------------------

  static async findById(id: string): Promise<VitalSign | null> {
    const result = await pool.query('SELECT * FROM vital_signs WHERE id = $1', [id]);
    return result.rows[0] ? new VitalSign(result.rows[0]) : null;
  }

  /** 100 lần đo gần nhất của một thành viên. */
  static async findByMember(familyMemberId: string): Promise<VitalSign[]> {
    const result = await pool.query(
      `SELECT vs.*, u.full_name AS recorder_name
       FROM vital_signs vs LEFT JOIN users u ON u.id = vs.recorded_by
       WHERE vs.family_member_id = $1 ORDER BY vs.measured_at DESC LIMIT 100`,
      [familyMemberId]
    );
    return result.rows.map((row) => new VitalSign(row));
  }

  static async create(input: VitalSignInput, recordedBy: string): Promise<VitalSign> {
    const result = await pool.query(
      `INSERT INTO vital_signs (
         systolic_bp, diastolic_bp, blood_glucose, glucose_state, heart_rate, temperature, height, weight, bmi, spo2,
         warning_level, custom_vital_name, custom_vital_value, family_member_id, recorded_by, notes, measured_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, COALESCE($17, CURRENT_TIMESTAMP))
       RETURNING *`,
      [...VitalSign.values(VitalSign.measurements(input)), input.familyMemberId, recordedBy, input.notes || null, input.measuredAt || null]
    );
    return new VitalSign(result.rows[0]);
  }

  static async update(id: string, input: Partial<VitalSignInput>): Promise<VitalSign | null> {
    const result = await pool.query(
      `UPDATE vital_signs SET
         systolic_bp = $1, diastolic_bp = $2, blood_glucose = $3, glucose_state = $4, heart_rate = $5, temperature = $6,
         height = $7, weight = $8, bmi = $9, spo2 = $10, warning_level = $11, custom_vital_name = $12, custom_vital_value = $13,
         notes = $14, measured_at = COALESCE($15, measured_at)
       WHERE id = $16 RETURNING *`,
      [...VitalSign.values(VitalSign.measurements(input)), input.notes || null, input.measuredAt || null, id]
    );
    return result.rows[0] ? new VitalSign(result.rows[0]) : null;
  }

  static async delete(id: string): Promise<void> {
    await pool.query('DELETE FROM vital_signs WHERE id = $1', [id]);
  }
}
