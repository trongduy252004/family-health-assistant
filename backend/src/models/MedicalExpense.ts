import { pool } from '../config/db';
import { DateString, Db, DbRow, toNumber, toText } from './base';
import type { FamilyMember } from './FamilyMember';
import type { MedicalRecord } from './MedicalRecord';

export type ExpenseCategory = 'Khám bệnh' | 'Mua thuốc' | 'Xét nghiệm' | 'Nằm viện' | 'Khác' | string;

export type MedicalExpenseInput = {
  familyMemberId: string;
  medicalRecordId?: string | null;
  category?: ExpenseCategory;
  totalAmount?: number;
  consultationFee?: number;
  labTestFee?: number;
  medicineFee?: number;
  expenseDate: DateString;
  notes?: string | null;
  receiptUrl?: string | null;
};

export type ExpenseTotals = {
  totalConsultation: number;
  totalLabTests: number;
  totalMedicine: number;
  totalAmount: number;
};

/** Các cột của lần khám gắn với khoản chi (nếu khoản chi lấy từ bệnh án). */
const RECORD_JOIN_COLUMNS = `
  mr.medical_facility AS record_facility,
  mr.record_type AS record_type,
  mr.reason_for_visit AS record_reason,
  mr.preliminary_diagnosis AS record_diagnosis,
  mr.examination_date AS record_date`;

const TOTALS_SQL = `
  COALESCE(SUM(me.consultation_fee), 0) AS total_consultation,
  COALESCE(SUM(me.lab_test_fee), 0) AS total_lab_tests,
  COALESCE(SUM(me.medicine_fee), 0) AS total_medicine,
  COALESCE(SUM(me.total_amount), 0) AS total_amount`;

const toTotals = (row: DbRow = {}): ExpenseTotals => ({
  totalConsultation: Number(row.total_consultation || 0),
  totalLabTests: Number(row.total_lab_tests || 0),
  totalMedicine: Number(row.total_medicine || 0),
  totalAmount: Number(row.total_amount || 0),
});

/** Khoản chi phí khám chữa bệnh (gia đình tự chi trả). */
export class MedicalExpense {
  private id: string;
  private familyMemberId: string;
  private familyMember: FamilyMember | null;
  private medicalRecordId: string | null;
  private medicalRecord: MedicalRecord | null;
  private category: ExpenseCategory;
  private consultationFee: number;
  private labTestFee: number;
  private medicineFee: number;
  private insuranceCovered: number;
  private totalAmount: number;
  private expenseDate: DateString;
  private notes: string | null;
  private receiptUrl: string | null;
  private createdAt: Date | null;
  private memberName: string | null;
  private recordFacility: string | null;
  private recordType: string | null;
  private recordReason: string | null;
  private recordDiagnosis: string | null;
  private recordDate: DateString | null;

  constructor(row: DbRow) {
    this.id = row.id;
    this.familyMemberId = row.family_member_id;
    this.familyMember = row.family_member ?? null;
    this.medicalRecordId = row.medical_record_id ?? null;
    this.medicalRecord = row.medical_record ?? null;
    this.category = row.category || 'Khác';
    this.consultationFee = toNumber(row.consultation_fee) ?? 0;
    this.labTestFee = toNumber(row.lab_test_fee) ?? 0;
    this.medicineFee = toNumber(row.medicine_fee) ?? 0;
    this.insuranceCovered = toNumber(row.insurance_covered) ?? 0;
    this.totalAmount = toNumber(row.total_amount) ?? 0;
    this.expenseDate = row.expense_date;
    this.notes = row.notes ?? null;
    this.receiptUrl = row.receipt_url ?? null;
    this.createdAt = row.created_at ?? null;
    this.memberName = row.member_name ?? null;
    this.recordFacility = row.record_facility ?? null;
    this.recordType = row.record_type ?? null;
    this.recordReason = row.record_reason ?? null;
    this.recordDiagnosis = row.record_diagnosis ?? null;
    this.recordDate = row.record_date ?? null;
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

  getMedicalRecord(): MedicalRecord | null {
    return this.medicalRecord;
  }

  setMedicalRecord(record: MedicalRecord | null): void {
    this.medicalRecord = record;
  }

  toJSON() {
    const { familyMember, medicalRecord, ...data } = this;
    return data;
  }

  /** Ghi nhận khoản chi. Nếu chỉ nhập tổng tiền thì tự xếp vào phí tương ứng với loại chi. */
  static async create(input: MedicalExpenseInput, db: Db = pool): Promise<MedicalExpense> {
    const category = input.category || 'Khám bệnh';
    let consultationFee = Number(input.consultationFee || 0);
    let labTestFee = Number(input.labTestFee || 0);
    let medicineFee = Number(input.medicineFee || 0);
    const given = input.totalAmount !== undefined && input.totalAmount !== null ? Number(input.totalAmount) : null;
    if (given !== null && given > 0) {
      if (category === 'Khám bệnh' && consultationFee === 0) consultationFee = given;
      else if (category === 'Mua thuốc' && medicineFee === 0) medicineFee = given;
      else if (category === 'Xét nghiệm' && labTestFee === 0) labTestFee = given;
    }
    const totalAmount = given !== null ? given : Math.max(0, consultationFee + labTestFee + medicineFee);
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      throw new RangeError('Số tiền chi phí y tế phải lớn hơn 0.');
    }

    const result = await db.query(
      `INSERT INTO medical_expenses (
         family_member_id, medical_record_id, category, consultation_fee, lab_test_fee,
         medicine_fee, insurance_covered, total_amount, expense_date, notes, receipt_url
       ) VALUES ($1, $2, $3, $4, $5, $6, 0, $7, $8, $9, $10)
       RETURNING *`,
      [
        input.familyMemberId,
        input.medicalRecordId || null,
        category,
        consultationFee,
        labTestFee,
        medicineFee,
        totalAmount,
        input.expenseDate,
        toText(input.notes),
        toText(input.receiptUrl),
      ]
    );
    return new MedicalExpense(result.rows[0]);
  }

  static async findById(id: string): Promise<MedicalExpense | null> {
    const result = await pool.query('SELECT * FROM medical_expenses WHERE id = $1', [id]);
    return result.rows[0] ? new MedicalExpense(result.rows[0]) : null;
  }

  static async findByMember(familyMemberId: string): Promise<MedicalExpense[]> {
    const result = await pool.query(
      `SELECT me.*, ${RECORD_JOIN_COLUMNS}
       FROM medical_expenses me
       LEFT JOIN medical_records mr ON mr.id = me.medical_record_id
       WHERE me.family_member_id = $1
       ORDER BY me.expense_date DESC`,
      [familyMemberId]
    );
    return result.rows.map((r) => new MedicalExpense(r));
  }

  static async findByFamily(familyId: string): Promise<MedicalExpense[]> {
    const result = await pool.query(
      `SELECT me.*, fm.display_name AS member_name, ${RECORD_JOIN_COLUMNS}
       FROM medical_expenses me
       JOIN family_members fm ON me.family_member_id = fm.id
       LEFT JOIN medical_records mr ON mr.id = me.medical_record_id
       WHERE fm.family_id = $1 OR fm.id = $1
       ORDER BY me.expense_date DESC, me.id`,
      [familyId]
    );
    return result.rows.map((r) => new MedicalExpense(r));
  }

  static async totalsByMember(familyMemberId: string): Promise<ExpenseTotals> {
    const result = await pool.query(
      `SELECT ${TOTALS_SQL} FROM medical_expenses me WHERE me.family_member_id = $1`,
      [familyMemberId]
    );
    return toTotals(result.rows[0]);
  }

  static async totalsByFamily(familyId: string): Promise<ExpenseTotals> {
    const result = await pool.query(
      `SELECT ${TOTALS_SQL}
       FROM medical_expenses me
       JOIN family_members fm ON me.family_member_id = fm.id
       WHERE fm.family_id = $1 OR fm.id = $1`,
      [familyId]
    );
    return toTotals(result.rows[0]);
  }

  static async totalsByFamilyMember(familyId: string): Promise<{ memberId: string; displayName: string; memberTotal: number }[]> {
    const result = await pool.query(
      `SELECT fm.id AS member_id, fm.display_name, COALESCE(SUM(me.total_amount), 0) AS member_total
       FROM family_members fm
       LEFT JOIN medical_expenses me ON me.family_member_id = fm.id
       WHERE fm.family_id = $1 OR fm.id = $1
       GROUP BY fm.id, fm.display_name
       ORDER BY member_total DESC, fm.display_name ASC`,
      [familyId]
    );
    return result.rows.map((r) => ({ memberId: r.member_id, displayName: r.display_name, memberTotal: Number(r.member_total || 0) }));
  }

  static async totalsByCategory(familyId: string): Promise<{ category: string; count: number; total: number }[]> {
    const result = await pool.query(
      `SELECT COALESCE(me.category, 'Khác') AS category, COUNT(me.id) AS count, COALESCE(SUM(me.total_amount), 0) AS total
       FROM medical_expenses me
       JOIN family_members fm ON me.family_member_id = fm.id
       WHERE fm.family_id = $1 OR fm.id = $1
       GROUP BY COALESCE(me.category, 'Khác')
       ORDER BY total DESC`,
      [familyId]
    );
    return result.rows.map((r) => ({ category: r.category, count: parseInt(r.count, 10) || 0, total: Number(r.total || 0) }));
  }

  static async delete(id: string): Promise<void> {
    await pool.query('DELETE FROM medical_expenses WHERE id = $1', [id]);
  }

  /** Thay toàn bộ khoản chi gắn với một bệnh án. */
  static async replaceForRecord(
    db: Db,
    record: { id: string; familyMemberId: string; examinationDate: DateString; medicalFacility: string },
    items: Omit<MedicalExpenseInput, 'familyMemberId' | 'expenseDate'>[]
  ): Promise<MedicalExpense[]> {
    await db.query('DELETE FROM medical_expenses WHERE medical_record_id = $1', [record.id]);
    const created: MedicalExpense[] = [];
    for (const item of items) {
      if (!(Number(item.totalAmount) > 0)) continue;
      created.push(
        await MedicalExpense.create({
          ...item,
          familyMemberId: record.familyMemberId,
          medicalRecordId: record.id,
          expenseDate: record.examinationDate,
          notes: item.notes || `Chi phí từ hồ sơ khám bệnh tại ${record.medicalFacility}`,
        }, db)
      );
    }
    return created;
  }

  /** Gỡ liên kết khoản chi khỏi bệnh án nhưng giữ số tiền trong thống kê. */
  static async unlinkRecord(db: Db, medicalRecordId: string): Promise<void> {
    await db.query('UPDATE medical_expenses SET medical_record_id = NULL WHERE medical_record_id = $1', [medicalRecordId]);
  }
}
