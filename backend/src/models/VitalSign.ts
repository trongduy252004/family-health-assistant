import { pool } from '../config/db';
import { DbRow, toNumber } from './base';
import { FamilyMember } from './FamilyMember';
import { User } from './User';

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

/** Một lần đo chỉ số sinh hiệu (bảng vital_signs). */
export class VitalSign {
  protected id: string; // id UUID (khoá chính, tự sinh)
  protected familyMember: FamilyMember | null; // family_member_id → family_members.id
  protected recorder: User | null; // recorded_by → users.id (người ghi nhận)
  protected systolicBp: number | null;
  protected diastolicBp: number | null;
  protected bloodGlucose: number | null;
  protected glucoseState: GlucoseState | null;
  protected heartRate: number | null;
  protected temperature: number | null;
  protected spo2: number | null;
  protected height: number | null;
  protected weight: number | null;
  protected bmi: number | null;
  protected customVitalName: string | null;
  protected customVitalValue: string | null;
  protected warningLevel: WarningLevel;
  protected notes: string | null;
  protected measuredAt: Date;

  constructor();
  constructor(
    familyMember: FamilyMember | null,
    recorder: User | null,
    systolicBp: number | null,
    diastolicBp: number | null,
    bloodGlucose: number | null,
    glucoseState: GlucoseState | null,
    heartRate: number | null,
    temperature: number | null,
    spo2: number | null,
    height: number | null,
    weight: number | null,
    bmi: number | null,
    customVitalName: string | null,
    customVitalValue: string | null,
    warningLevel: WarningLevel,
    notes: string | null,
    measuredAt: Date
  );
  constructor(
    familyMember: FamilyMember | null = null,
    recorder: User | null = null,
    systolicBp: number | null = null,
    diastolicBp: number | null = null,
    bloodGlucose: number | null = null,
    glucoseState: GlucoseState | null = null,
    heartRate: number | null = null,
    temperature: number | null = null,
    spo2: number | null = null,
    height: number | null = null,
    weight: number | null = null,
    bmi: number | null = null,
    customVitalName: string | null = null,
    customVitalValue: string | null = null,
    warningLevel: WarningLevel = 'normal',
    notes: string | null = null,
    measuredAt: Date = new Date()
  ) {
    this.id = '';
    this.familyMember = familyMember;
    this.recorder = recorder;
    this.systolicBp = systolicBp;
    this.diastolicBp = diastolicBp;
    this.bloodGlucose = bloodGlucose;
    this.glucoseState = glucoseState;
    this.heartRate = heartRate;
    this.temperature = temperature;
    this.spo2 = spo2;
    this.height = height;
    this.weight = weight;
    this.bmi = bmi;
    this.customVitalName = customVitalName;
    this.customVitalValue = customVitalValue;
    this.warningLevel = warningLevel;
    this.notes = notes;
    this.measuredAt = measuredAt;
  }

  /** Ánh xạ một dòng của bảng vital_signs (kèm tên người ghi nếu có JOIN users) thành đối tượng. */
  static fromRow(row: DbRow): VitalSign {
    const vital = new VitalSign(
      row.family_member_id ? FamilyMember.fromRow({ id: row.family_member_id }) : null,
      row.recorded_by ? User.fromRow({ id: row.recorded_by, full_name: row.recorder_name ?? null }) : null,
      toNumber(row.systolic_bp),
      toNumber(row.diastolic_bp),
      toNumber(row.blood_glucose),
      row.glucose_state ?? null,
      toNumber(row.heart_rate),
      toNumber(row.temperature),
      toNumber(row.spo2),
      toNumber(row.height),
      toNumber(row.weight),
      toNumber(row.bmi),
      row.custom_vital_name ?? null,
      row.custom_vital_value ?? null,
      row.warning_level || 'normal',
      row.notes ?? null,
      row.measured_at
    );
    vital.id = row.id;
    return vital;
  }

  getId(): string {
    return this.id;
  }

  getFamilyMemberId(): string {
    return this.familyMember?.getId() ?? '';
  }

  getFamilyMember(): FamilyMember | null {
    return this.familyMember;
  }

  getRecorder(): User | null {
    return this.recorder;
  }

  toJSON() {
    return {
      id: this.id,
      familyMemberId: this.familyMember?.getId(),
      recordedBy: this.recorder?.getId() ?? null,
      systolicBp: this.systolicBp,
      diastolicBp: this.diastolicBp,
      bloodGlucose: this.bloodGlucose,
      glucoseState: this.glucoseState,
      heartRate: this.heartRate,
      temperature: this.temperature,
      spo2: this.spo2,
      height: this.height,
      weight: this.weight,
      bmi: this.bmi,
      customVitalName: this.customVitalName,
      customVitalValue: this.customVitalValue,
      warningLevel: this.warningLevel,
      notes: this.notes,
      measuredAt: this.measuredAt,
      recorderName: this.recorder?.getFullName() ?? null,
    };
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
    return result.rows[0] ? VitalSign.fromRow(result.rows[0]) : null;
  }

  /** 100 lần đo gần nhất của một thành viên. */
  static async findByMember(familyMemberId: string): Promise<VitalSign[]> {
    const result = await pool.query(
      `SELECT vs.*, u.full_name AS recorder_name
       FROM vital_signs vs LEFT JOIN users u ON u.id = vs.recorded_by
       WHERE vs.family_member_id = $1 ORDER BY vs.measured_at DESC LIMIT 100`,
      [familyMemberId]
    );
    return result.rows.map((row) => VitalSign.fromRow(row));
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
    return VitalSign.fromRow(result.rows[0]);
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
    return result.rows[0] ? VitalSign.fromRow(result.rows[0]) : null;
  }

  static async delete(id: string): Promise<void> {
    await pool.query('DELETE FROM vital_signs WHERE id = $1', [id]);
  }
}
