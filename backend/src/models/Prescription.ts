import { DateString, Db, DbRow } from './base';
import { Medication, MedicationInput } from './Medication';
import type { MedicalRecord } from './MedicalRecord';

export type PrescriptionInput = {
  prescriptionName?: string;
  medications: MedicationInput[];
};

/** Đơn thuốc của một lần khám, gồm nhiều loại thuốc. */
export class Prescription {
  private id: string;
  private medicalRecordId: string;
  private medicalRecord: MedicalRecord | null;
  private prescriptionName: string;
  private medications: Medication[];
  private createdAt: Date | null;

  constructor(row: DbRow) {
    this.id = row.id;
    this.medicalRecordId = row.medical_record_id;
    this.medicalRecord = row.medical_record ?? null;
    this.prescriptionName = row.prescription_name;
    this.medications = (row.medications || []).map((m: DbRow) => new Medication(m));
    this.createdAt = row.created_at ?? null;
  }

  getMedicalRecord(): MedicalRecord | null {
    return this.medicalRecord;
  }

  setMedicalRecord(record: MedicalRecord | null): void {
    this.medicalRecord = record;
  }

  getMedications(): Medication[] {
    return this.medications;
  }

  toJSON() {
    const { medicalRecord, ...data } = this;
    return data;
  }

  /** Tạo đơn thuốc kèm danh sách thuốc cho bệnh án. */
  static async create(db: Db, medicalRecordId: string, input: PrescriptionInput, defaultStartDate?: DateString): Promise<Prescription> {
    const result = await db.query(
      `INSERT INTO prescriptions (medical_record_id, prescription_name) VALUES ($1, $2) RETURNING *`,
      [medicalRecordId, input.prescriptionName || 'Đơn thuốc điều trị']
    );
    const prescription = new Prescription(result.rows[0]);
    for (const item of input.medications) {
      prescription.medications.push(await Medication.create(db, prescription.id, item, defaultStartDate));
    }
    return prescription;
  }

  /** Xoá toàn bộ đơn thuốc (và thuốc) của bệnh án. */
  static async deleteByRecord(db: Db, medicalRecordId: string): Promise<void> {
    await db.query(
      'DELETE FROM medications WHERE prescription_id IN (SELECT id FROM prescriptions WHERE medical_record_id = $1)',
      [medicalRecordId]
    );
    await db.query('DELETE FROM prescriptions WHERE medical_record_id = $1', [medicalRecordId]);
  }
}
