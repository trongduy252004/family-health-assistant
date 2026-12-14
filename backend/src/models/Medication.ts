import { pool } from '../config/db';
import { DateString, Db, DbRow, todayString, toText } from './base';
import { Prescription } from './Prescription';

export type MedicationTiming = { morning: boolean; noon: boolean; evening: boolean };
export type MedicationInstruction = 'before_meal' | 'after_meal' | 'with_meal';

export type MedicationInput = {
  name: string;
  dosage?: string;
  frequency?: string;
  timing?: MedicationTiming;
  instructions?: MedicationInstruction;
  totalQuantity?: string | null;
  usageInstructions?: string | null;
  startDate?: DateString;
  endDate?: DateString | null;
};

const DEFAULT_TIMING: MedicationTiming = { morning: true, noon: false, evening: true };

/** Một loại thuốc trong đơn thuốc (bảng medications). */
export class Medication {
  protected id: string; // id UUID (khoá chính, tự sinh)
  protected prescription: Prescription | null; // prescription_id → prescriptions.id
  protected name: string;
  protected dosage: string;
  protected frequency: string;
  protected timing: MedicationTiming; // cột JSONB
  protected instructions: MedicationInstruction;
  protected totalQuantity: string | null;
  protected usageInstructions: string | null;
  protected startDate: DateString;
  protected endDate: DateString | null;

  constructor();
  constructor(
    prescription: Prescription | null,
    name: string,
    dosage: string,
    frequency: string,
    timing: MedicationTiming,
    instructions: MedicationInstruction,
    totalQuantity: string | null,
    usageInstructions: string | null,
    startDate: DateString,
    endDate: DateString | null
  );
  constructor(
    prescription: Prescription | null = null,
    name = '',
    dosage = '',
    frequency = '',
    timing: MedicationTiming = DEFAULT_TIMING,
    instructions: MedicationInstruction = 'after_meal',
    totalQuantity: string | null = null,
    usageInstructions: string | null = null,
    startDate: DateString = '',
    endDate: DateString | null = null
  ) {
    this.id = '';
    this.prescription = prescription;
    this.name = name;
    this.dosage = dosage;
    this.frequency = frequency;
    this.timing = timing;
    this.instructions = instructions;
    this.totalQuantity = totalQuantity;
    this.usageInstructions = usageInstructions;
    this.startDate = startDate;
    this.endDate = endDate;
  }

  /** Ánh xạ một dòng của bảng medications thành đối tượng. */
  static fromRow(row: DbRow): Medication {
    const medication = new Medication(
      row.prescription_id ? Prescription.fromRow({ id: row.prescription_id }) : null,
      row.name,
      row.dosage,
      row.frequency,
      typeof row.timing === 'string' ? JSON.parse(row.timing) : row.timing || DEFAULT_TIMING,
      row.instructions,
      row.total_quantity ?? null,
      row.usage_instructions ?? null,
      row.start_date,
      row.end_date ?? null
    );
    medication.id = row.id;
    return medication;
  }

  getId(): string {
    return this.id;
  }

  getPrescription(): Prescription | null {
    return this.prescription;
  }

  toJSON() {
    return {
      id: this.id,
      prescriptionId: this.prescription?.getId(),
      name: this.name,
      dosage: this.dosage,
      frequency: this.frequency,
      timing: this.timing,
      instructions: this.instructions,
      totalQuantity: this.totalQuantity,
      usageInstructions: this.usageInstructions,
      startDate: this.startDate,
      endDate: this.endDate,
    };
  }

  static async create(db: Db, prescriptionId: string, input: MedicationInput, defaultStartDate?: DateString): Promise<Medication> {
    const result = await db.query(
      `INSERT INTO medications (
         prescription_id, name, dosage, frequency, timing, instructions, start_date, end_date,
         total_quantity, usage_instructions
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        prescriptionId,
        input.name,
        String(input.dosage || 'Theo chỉ định').slice(0, 50),
        String(input.frequency || 'Hàng ngày').slice(0, 100),
        JSON.stringify(input.timing || DEFAULT_TIMING),
        input.instructions || 'after_meal',
        input.startDate || defaultStartDate || todayString(),
        input.endDate || null,
        toText(input.totalQuantity, 100),
        toText(input.usageInstructions),
      ]
    );
    return Medication.fromRow(result.rows[0]);
  }

  /** Các thuốc trong những lần khám gần nhất của một thành viên (dùng cho thẻ y tế khẩn cấp). */
  static async findRecentByMember(familyMemberId: string, limit = 5): Promise<Medication[]> {
    const result = await pool.query(
      `SELECT m.* FROM medications m
       JOIN prescriptions p ON p.id = m.prescription_id
       JOIN medical_records mr ON mr.id = p.medical_record_id
       WHERE mr.family_member_id = $1
       ORDER BY mr.examination_date DESC LIMIT $2`,
      [familyMemberId, limit]
    );
    return result.rows.map((row) => Medication.fromRow(row));
  }
}
