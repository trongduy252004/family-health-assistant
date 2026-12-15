import { DateString, Db, DbRow } from './base';
import { Medication, MedicationInput } from './Medication';
import { MedicalRecord } from './MedicalRecord';

export type PrescriptionInput = {
  prescriptionName?: string;
  medications: MedicationInput[];
};

/** Đơn thuốc của một lần khám, gồm nhiều loại thuốc (bảng prescriptions). */
export class Prescription {
  protected id: string; // id UUID (khoá chính, tự sinh)
  protected medicalRecord: MedicalRecord | null; // medical_record_id → medical_records.id
  protected prescriptionName: string;
  protected createdAt: Date | null;

  constructor();
  constructor(medicalRecord: MedicalRecord | null, prescriptionName: string, createdAt: Date | null);
  constructor(medicalRecord: MedicalRecord | null = null, prescriptionName = '', createdAt: Date | null = null) {
    this.id = '';
    this.medicalRecord = medicalRecord;
    this.prescriptionName = prescriptionName;
    this.createdAt = createdAt;
  }

  /** Ánh xạ một dòng của bảng prescriptions thành đối tượng. */
  static fromRow(row: DbRow): Prescription {
    const prescription = new Prescription(
      row.medical_record_id ? MedicalRecord.fromRow({ id: row.medical_record_id }) : null,
      row.prescription_name,
      row.created_at ?? null
    );
    prescription.id = row.id;
    return prescription;
  }

  getId(): string {
    return this.id;
  }

  getMedicalRecord(): MedicalRecord | null {
    return this.medicalRecord;
  }

  toJSON() {
    return {
      id: this.id,
      medicalRecordId: this.medicalRecord?.getId(),
      prescriptionName: this.prescriptionName,
      createdAt: this.createdAt,
    };
  }

  /** Dữ liệu trả về cho ứng dụng: đơn thuốc kèm các thuốc thuộc đơn (row.medications do câu truy vấn gom từ bảng medications). */
  static toDetailJSON(row: DbRow) {
    return {
      ...Prescription.fromRow(row).toJSON(),
      medications: ((row.medications || []) as DbRow[]).map((m) => Medication.fromRow(m).toJSON()),
    };
  }

  /** Tạo đơn thuốc kèm danh sách thuốc cho bệnh án. */
  static async create(db: Db, medicalRecordId: string, input: PrescriptionInput, defaultStartDate?: DateString): Promise<void> {
    const result = await db.query(
      `INSERT INTO prescriptions (medical_record_id, prescription_name) VALUES ($1, $2) RETURNING *`,
      [medicalRecordId, input.prescriptionName || 'Đơn thuốc điều trị']
    );
    const prescriptionId: string = result.rows[0].id;
    for (const item of input.medications) {
      await Medication.create(db, prescriptionId, item, defaultStartDate);
    }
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
