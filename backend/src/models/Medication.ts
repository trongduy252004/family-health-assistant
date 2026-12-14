import { pool } from '../config/db';
import { DateString, Db, DbRow, todayString, toText } from './base';
import type { Prescription } from './Prescription';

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

/** Một loại thuốc trong đơn thuốc. */
export class Medication {
  private id: string;
  private prescriptionId: string;
  private prescription: Prescription | null;
  private name: string;
  private dosage: string;
  private frequency: string;
  private timing: MedicationTiming;
  private instructions: MedicationInstruction;
  private totalQuantity: string | null;
  private usageInstructions: string | null;
  private startDate: DateString;
  private endDate: DateString | null;

  constructor(row: DbRow) {
    this.id = row.id;
    this.prescriptionId = row.prescription_id;
    this.prescription = row.prescription ?? null;
    this.name = row.name;
    this.dosage = row.dosage;
    this.frequency = row.frequency;
    this.timing = typeof row.timing === 'string' ? JSON.parse(row.timing) : row.timing || DEFAULT_TIMING;
    this.instructions = row.instructions;
    this.totalQuantity = row.total_quantity ?? null;
    this.usageInstructions = row.usage_instructions ?? null;
    this.startDate = row.start_date;
    this.endDate = row.end_date ?? null;
  }

  getPrescription(): Prescription | null {
    return this.prescription;
  }

  setPrescription(prescription: Prescription | null): void {
    this.prescription = prescription;
  }

  toJSON() {
    const { prescription, ...data } = this;
    return data;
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
    return new Medication(result.rows[0]);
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
    return result.rows.map((row) => new Medication(row));
  }
}
