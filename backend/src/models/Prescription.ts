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
  protected medications: Medication[]; // quan hệ hợp thành: thuốc thuộc đơn (medications.prescription_id)

  constructor();
  constructor(medicalRecord: MedicalRecord | null, prescriptionName: string, createdAt: Date | null, medications: Medication[]);
  constructor(medicalRecord: MedicalRecord | null = null, prescriptionName = '', createdAt: Date | null = null, medications: Medication[] = []) {
    this.id = '';
    this.medicalRecord = medicalRecord;
    this.prescriptionName = prescriptionName;
    this.createdAt = createdAt;
    this.medications = medications;
  }

  /** Ánh xạ một dòng của bảng prescriptions (kèm mảng thuốc nếu câu truy vấn có gom) thành đối tượng. */
  static fromRow(row: DbRow): Prescription {
    const prescription = new Prescription(
      row.medical_record_id ? MedicalRecord.fromRow({ id: row.medical_record_id }) : null,
      row.prescription_name,
      row.created_at ?? null,
      (row.medications || []).map((m: DbRow) => Medication.fromRow(m))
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

  getMedications(): Medication[] {
    return this.medications;
  }

  toJSON() {
    return {
      id: this.id,
      medicalRecordId: this.medicalRecord?.getId(),
      prescriptionName: this.prescriptionName,
      medications: this.medications,
      createdAt: this.createdAt,
    };
  }

  /** Tạo đơn thuốc kèm danh sách thuốc cho bệnh án. */
  static async create(db: Db, medicalRecordId: string, input: PrescriptionInput, defaultStartDate?: DateString): Promise<Prescription> {
    const result = await db.query(
      `INSERT INTO prescriptions (medical_record_id, prescription_name) VALUES ($1, $2) RETURNING *`,
      [medicalRecordId, input.prescriptionName || 'Đơn thuốc điều trị']
    );
    const prescription = Prescription.fromRow(result.rows[0]);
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
