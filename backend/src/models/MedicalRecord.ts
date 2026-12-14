import { PoolClient } from 'pg';
import { pool } from '../config/db';
import { OCRScanParams, scanMedicalDocumentImage } from '../services/ai.service';
import { DateString, Db, DbRow, todayString, toDateString, toText, withTransaction } from './base';
import { LabResult, LabResultInput } from './LabResult';
import { MedicalExpense, MedicalExpenseInput } from './MedicalExpense';
import { Prescription, PrescriptionInput } from './Prescription';
import { FamilyMember } from './FamilyMember';
import { User } from './User';

export const RECORD_TYPES = ['new_exam', 're_exam', 'periodic_exam', 'lab_test', 'inpatient', 'vaccination'] as const;
export type RecordType = (typeof RECORD_TYPES)[number];

/** Ảnh giấy tờ đính kèm bệnh án, kèm nội dung và kết luận ghi trên ảnh. */
export type DocumentImage = { uri: string; content?: string; conclusion?: string };

/** Sinh hiệu đo tại lần khám. */
export type VisitVitals = {
  pulse: number | null;
  systolicBp: number | null;
  diastolicBp: number | null;
  temperature: number | null;
  weight: number | null;
  spo2: number | null;
};

/** Trường đặc thù theo loại giấy tờ, lưu trong cột JSONB `details`. */
export type RecordDetails = {
  visitVitals?: VisitVitals;
  treatmentMethod?: string;
  vaccine?: { name?: string; disease?: string; doseOrder?: number; lotNumber?: string; reaction?: string };
};

export type MedicalRecordInput = {
  familyMemberId?: string;
  medicalFacility?: string;
  recordType?: RecordType;
  reasonForVisit?: string;
  preliminaryDiagnosis?: string | null;
  doctorConclusion?: string | null;
  documentImages?: Array<string | DocumentImage>;
  examinationDate?: DateString;
  department?: string | null;
  doctorName?: string | null;
  icdCode?: string | null;
  followUpDate?: DateString | null;
  admissionDate?: DateString | null;
  dischargeDate?: DateString | null;
  details?: RecordDetails | null;
  labResults?: LabResultInput[];
  prescription?: PrescriptionInput;
  expenses?: Omit<MedicalExpenseInput, 'familyMemberId' | 'expenseDate'>[];
};

const boundedNumber = (v: unknown, min: number, max: number): number | null => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};

const normalizeIcd = (v: unknown): string | null => {
  const m = String(v || '').toUpperCase().replace(/\s+/g, '').match(/^[A-Z]\d{2}(\.\d{1,2})?/);
  return m ? m[0] : null;
};

const normalizeDetails = (raw: any): RecordDetails | null => {
  if (!raw || typeof raw !== 'object') return null;
  const out: RecordDetails = {};
  const v = raw.visitVitals || {};
  const vitals: VisitVitals = {
    pulse: boundedNumber(v.pulse, 20, 250),
    systolicBp: boundedNumber(v.systolicBp, 50, 260),
    diastolicBp: boundedNumber(v.diastolicBp, 30, 180),
    temperature: boundedNumber(v.temperature, 30, 45),
    weight: boundedNumber(v.weight, 0.5, 400),
    spo2: boundedNumber(v.spo2, 50, 100),
  };
  if (Object.values(vitals).some((x) => x !== null)) out.visitVitals = vitals;
  const treatmentMethod = toText(raw.treatmentMethod, 1000);
  if (treatmentMethod) out.treatmentMethod = treatmentMethod;
  const vac = raw.vaccine || {};
  const vaccine = {
    name: toText(vac.name, 150) || undefined,
    disease: toText(vac.disease, 255) || undefined,
    doseOrder: boundedNumber(vac.doseOrder, 1, 10) || undefined,
    lotNumber: toText(vac.lotNumber, 50) || undefined,
    reaction: toText(vac.reaction, 500) || undefined,
  };
  if (Object.values(vaccine).some((x) => x !== undefined)) out.vaccine = vaccine;
  return Object.keys(out).length ? out : null;
};

const parseImages = (raw: unknown): DocumentImage[] => {
  if (!raw) return [];
  let list: unknown = raw;
  if (typeof raw === 'string') {
    try {
      list = raw.startsWith('[') ? JSON.parse(raw) : [raw];
    } catch {
      list = [raw];
    }
  }
  return (Array.isArray(list) ? list : [])
    .map((im): DocumentImage | null => (typeof im === 'string' ? { uri: im } : im && typeof im === 'object' && (im as DocumentImage).uri ? (im as DocumentImage) : null))
    .filter((im): im is DocumentImage => im !== null);
};

/** Câu truy vấn bệnh án kèm người ghi, đơn thuốc, chi phí và chỉ số xét nghiệm (dùng chung cho mọi lần đọc). */
const SELECT_RECORD_SQL = `
  SELECT mr.*,
    u.full_name AS recorder_name,
    COALESCE((
      SELECT json_agg(json_build_object(
        'id', p.id, 'medical_record_id', p.medical_record_id, 'prescription_name', p.prescription_name,
        'created_at', p.created_at,
        'medications', (SELECT COALESCE(json_agg(m.* ORDER BY m.name), '[]'::json) FROM medications m WHERE m.prescription_id = p.id)
      ) ORDER BY p.created_at)
      FROM prescriptions p WHERE p.medical_record_id = mr.id
    ), '[]'::json) AS prescriptions,
    COALESCE((
      SELECT json_agg(me.* ORDER BY me.expense_date DESC, me.id ASC)
      FROM medical_expenses me WHERE me.medical_record_id = mr.id
    ), '[]'::json) AS expenses,
    COALESCE((
      SELECT json_agg(lr.* ORDER BY lr.sort_order, lr.created_at)
      FROM lab_results lr WHERE lr.medical_record_id = mr.id
    ), '[]'::json) AS lab_results
  FROM medical_records mr
  LEFT JOIN users u ON mr.recorded_by = u.id`;

/** Hồ sơ một lần khám chữa bệnh của thành viên gia đình (bảng medical_records). */
export class MedicalRecord {
  protected id: string; // id UUID (khoá chính, tự sinh)
  protected familyMember: FamilyMember | null; // family_member_id → family_members.id
  protected recorder: User | null; // recorded_by → users.id (người ghi bệnh án)
  protected medicalFacility: string;
  protected recordType: RecordType;
  protected reasonForVisit: string;
  protected preliminaryDiagnosis: string | null;
  protected doctorConclusion: string | null;
  protected documentImageUrl: string | null; // cột TEXT chứa mảng JSON ảnh giấy tờ
  protected examinationDate: DateString;
  protected department: string | null;
  protected doctorName: string | null;
  protected icdCode: string | null;
  protected followUpDate: DateString | null;
  protected admissionDate: DateString | null;
  protected dischargeDate: DateString | null;
  protected details: RecordDetails | null; // cột JSONB
  protected createdAt: Date | null;
  protected updatedAt: Date | null;
  protected prescriptions: Prescription[]; // quan hệ hợp thành: đơn thuốc (prescriptions.medical_record_id)
  protected labResults: LabResult[]; // quan hệ hợp thành: chỉ số xét nghiệm (lab_results.medical_record_id)
  protected expenses: MedicalExpense[]; // khoản chi gắn với lần khám (medical_expenses.medical_record_id)

  constructor();
  constructor(
    familyMember: FamilyMember | null,
    recorder: User | null,
    medicalFacility: string,
    recordType: RecordType,
    reasonForVisit: string,
    preliminaryDiagnosis: string | null,
    doctorConclusion: string | null,
    documentImageUrl: string | null,
    examinationDate: DateString,
    department: string | null,
    doctorName: string | null,
    icdCode: string | null,
    followUpDate: DateString | null,
    admissionDate: DateString | null,
    dischargeDate: DateString | null,
    details: RecordDetails | null,
    createdAt: Date | null,
    updatedAt: Date | null,
    prescriptions: Prescription[],
    labResults: LabResult[],
    expenses: MedicalExpense[]
  );
  constructor(
    familyMember: FamilyMember | null = null,
    recorder: User | null = null,
    medicalFacility = '',
    recordType: RecordType = 'new_exam',
    reasonForVisit = '',
    preliminaryDiagnosis: string | null = null,
    doctorConclusion: string | null = null,
    documentImageUrl: string | null = null,
    examinationDate: DateString = '',
    department: string | null = null,
    doctorName: string | null = null,
    icdCode: string | null = null,
    followUpDate: DateString | null = null,
    admissionDate: DateString | null = null,
    dischargeDate: DateString | null = null,
    details: RecordDetails | null = null,
    createdAt: Date | null = null,
    updatedAt: Date | null = null,
    prescriptions: Prescription[] = [],
    labResults: LabResult[] = [],
    expenses: MedicalExpense[] = []
  ) {
    this.id = '';
    this.familyMember = familyMember;
    this.recorder = recorder;
    this.medicalFacility = medicalFacility;
    this.recordType = recordType;
    this.reasonForVisit = reasonForVisit;
    this.preliminaryDiagnosis = preliminaryDiagnosis;
    this.doctorConclusion = doctorConclusion;
    this.documentImageUrl = documentImageUrl;
    this.examinationDate = examinationDate;
    this.department = department;
    this.doctorName = doctorName;
    this.icdCode = icdCode;
    this.followUpDate = followUpDate;
    this.admissionDate = admissionDate;
    this.dischargeDate = dischargeDate;
    this.details = details;
    this.createdAt = createdAt;
    this.updatedAt = updatedAt;
    this.prescriptions = prescriptions;
    this.labResults = labResults;
    this.expenses = expenses;
  }

  /** Ánh xạ một dòng của SELECT_RECORD_SQL (kèm đơn thuốc, chi phí, xét nghiệm đã gom) thành đối tượng. */
  static fromRow(row: DbRow): MedicalRecord {
    const record = new MedicalRecord(
      row.family_member_id ? FamilyMember.fromRow({ id: row.family_member_id }) : null,
      row.recorded_by ? User.fromRow({ id: row.recorded_by, full_name: row.recorder_name ?? null }) : null,
      row.medical_facility,
      row.record_type,
      row.reason_for_visit,
      row.preliminary_diagnosis ?? null,
      row.doctor_conclusion ?? null,
      row.document_image_url ?? null,
      row.examination_date,
      row.department ?? null,
      row.doctor_name ?? null,
      row.icd_code ?? null,
      row.follow_up_date ?? null,
      row.admission_date ?? null,
      row.discharge_date ?? null,
      row.details ?? null,
      row.created_at ?? null,
      row.updated_at ?? null,
      (row.prescriptions || []).map((p: DbRow) => Prescription.fromRow(p)),
      (row.lab_results || []).map((l: DbRow) => LabResult.fromRow(l)),
      (row.expenses || []).map((e: DbRow) => MedicalExpense.fromRow(e))
    );
    record.id = row.id;
    return record;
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

  getMedicalFacility(): string {
    return this.medicalFacility;
  }

  getRecordType(): RecordType {
    return this.recordType;
  }

  getReasonForVisit(): string {
    return this.reasonForVisit;
  }

  getPreliminaryDiagnosis(): string | null {
    return this.preliminaryDiagnosis;
  }

  getExaminationDate(): DateString {
    return this.examinationDate;
  }

  /** Ảnh giấy tờ đọc từ cột document_image_url. */
  getDocumentImages(): DocumentImage[] {
    return parseImages(this.documentImageUrl);
  }

  getPrescriptions(): Prescription[] {
    return this.prescriptions;
  }

  getExpenses(): MedicalExpense[] {
    return this.expenses;
  }

  getLabResults(): LabResult[] {
    return this.labResults;
  }

  toJSON() {
    return {
      id: this.id,
      familyMemberId: this.familyMember?.getId(),
      recordedBy: this.recorder?.getId(),
      recorderName: this.recorder?.getFullName() ?? null,
      medicalFacility: this.medicalFacility,
      recordType: this.recordType,
      reasonForVisit: this.reasonForVisit,
      preliminaryDiagnosis: this.preliminaryDiagnosis,
      doctorConclusion: this.doctorConclusion,
      documentImages: this.getDocumentImages(),
      examinationDate: this.examinationDate,
      department: this.department,
      doctorName: this.doctorName,
      icdCode: this.icdCode,
      followUpDate: this.followUpDate,
      admissionDate: this.admissionDate,
      dischargeDate: this.dischargeDate,
      details: this.details,
      prescriptions: this.prescriptions,
      expenses: this.expenses,
      labResults: this.labResults,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }

  /** Kiểm tra dữ liệu nhập: trường bắt buộc, ngày khám, ngày tái khám, ngày ra viện, ghi chú ảnh. Trả về lỗi hoặc null. */
  static validate(input: MedicalRecordInput, isCreate: boolean): string | null {
    if (isCreate && (!input.familyMemberId || !input.medicalFacility || !input.recordType || !input.reasonForVisit || !input.examinationDate)) {
      return 'Vui lòng điền đủ các trường bắt buộc: thành viên, nơi khám, loại khám, lý do khám và ngày khám.';
    }
    if (input.recordType && !RECORD_TYPES.includes(input.recordType)) return 'Loại khám không hợp lệ.';
    const exam = toDateString(input.examinationDate);
    if (exam) {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      if (exam > tomorrow.toISOString().slice(0, 10)) return 'Ngày khám bệnh không thể là ngày trong tương lai.';
    }
    const follow = toDateString(input.followUpDate);
    if (exam && follow && follow <= exam) return 'Ngày hẹn tái khám phải sau ngày khám.';
    const admit = toDateString(input.admissionDate) || exam;
    const discharge = toDateString(input.dischargeDate);
    if (admit && discharge && discharge < admit) return 'Ngày ra viện không thể trước ngày vào viện.';
    for (const im of input.documentImages || []) {
      if (im && typeof im === 'object') {
        if (String(im.content ?? '').length > 500) return 'Nội dung của ảnh tối đa 500 ký tự.';
        if (String(im.conclusion ?? '').length > 500) return 'Kết luận của ảnh tối đa 500 ký tự.';
      }
    }
    return null;
  }

  static async findById(id: string): Promise<MedicalRecord | null> {
    const result = await pool.query(`${SELECT_RECORD_SQL} WHERE mr.id = $1`, [id]);
    return result.rows[0] ? MedicalRecord.fromRow(result.rows[0]) : null;
  }

  static async findByMember(familyMemberId: string): Promise<MedicalRecord[]> {
    const result = await pool.query(
      `${SELECT_RECORD_SQL} WHERE mr.family_member_id = $1 ORDER BY mr.examination_date DESC, mr.created_at DESC`,
      [familyMemberId]
    );
    return result.rows.map((r) => MedicalRecord.fromRow(r));
  }

  /** Tạo bệnh án kèm đơn thuốc, chi phí, chỉ số xét nghiệm, lịch tái khám và mũi tiêm (một giao dịch). */
  static async create(input: MedicalRecordInput, recordedBy: string): Promise<MedicalRecord> {
    return withTransaction(async (client) => {
      const details = normalizeDetails(input.details);
      const images = parseImages(input.documentImages);
      const inserted = await client.query(
        `INSERT INTO medical_records (
           family_member_id, recorded_by, medical_facility, record_type, reason_for_visit,
           preliminary_diagnosis, doctor_conclusion, document_image_url, examination_date,
           department, doctor_name, icd_code, follow_up_date, admission_date, discharge_date, details
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
         RETURNING id`,
        [
          input.familyMemberId,
          recordedBy,
          input.medicalFacility,
          input.recordType,
          input.reasonForVisit,
          toText(input.preliminaryDiagnosis),
          toText(input.doctorConclusion),
          images.length ? JSON.stringify(images) : null,
          input.examinationDate,
          toText(input.department, 150),
          toText(input.doctorName, 150),
          normalizeIcd(input.icdCode),
          toDateString(input.followUpDate),
          toDateString(input.admissionDate),
          toDateString(input.dischargeDate),
          details ? JSON.stringify(details) : null,
        ]
      );
      const id: string = inserted.rows[0].id;
      await MedicalRecord.saveChildren(client, id, input, recordedBy, { labResults: true, prescription: true, expenses: true, extras: true });
      return id;
    }).then((id) => MedicalRecord.findById(id) as Promise<MedicalRecord>);
  }

  /** Cập nhật bệnh án. Trường nào không gửi lên thì giữ nguyên. */
  static async update(id: string, input: MedicalRecordInput, updatedBy: string): Promise<MedicalRecord | null> {
    const has = (key: keyof MedicalRecordInput) => input[key] !== undefined;
    return withTransaction(async (client) => {
      const details = normalizeDetails(input.details);
      const images = parseImages(input.documentImages);
      const updated = await client.query(
        `UPDATE medical_records SET
           family_member_id = COALESCE($2, family_member_id),
           medical_facility = COALESCE($3, medical_facility),
           record_type = COALESCE($4, record_type),
           reason_for_visit = COALESCE($5, reason_for_visit),
           preliminary_diagnosis = CASE WHEN $6::boolean THEN $7 ELSE preliminary_diagnosis END,
           doctor_conclusion = CASE WHEN $8::boolean THEN $9 ELSE doctor_conclusion END,
           document_image_url = CASE WHEN $10::boolean THEN $11 ELSE document_image_url END,
           examination_date = COALESCE($12, examination_date),
           department = CASE WHEN $13::boolean THEN $14 ELSE department END,
           doctor_name = CASE WHEN $15::boolean THEN $16 ELSE doctor_name END,
           icd_code = CASE WHEN $17::boolean THEN $18 ELSE icd_code END,
           follow_up_date = CASE WHEN $19::boolean THEN $20::date ELSE follow_up_date END,
           admission_date = CASE WHEN $21::boolean THEN $22::date ELSE admission_date END,
           discharge_date = CASE WHEN $23::boolean THEN $24::date ELSE discharge_date END,
           details = CASE WHEN $25::boolean THEN $26::jsonb ELSE details END,
           updated_at = CURRENT_TIMESTAMP
         WHERE id = $1
         RETURNING id`,
        [
          id,
          input.familyMemberId || null,
          input.medicalFacility || null,
          input.recordType || null,
          input.reasonForVisit || null,
          has('preliminaryDiagnosis'), toText(input.preliminaryDiagnosis),
          has('doctorConclusion'), toText(input.doctorConclusion),
          has('documentImages'), images.length ? JSON.stringify(images) : null,
          input.examinationDate || null,
          has('department'), toText(input.department, 150),
          has('doctorName'), toText(input.doctorName, 150),
          has('icdCode'), normalizeIcd(input.icdCode),
          has('followUpDate'), toDateString(input.followUpDate),
          has('admissionDate'), toDateString(input.admissionDate),
          has('dischargeDate'), toDateString(input.dischargeDate),
          has('details'), details ? JSON.stringify(details) : null,
        ]
      );
      if (updated.rows.length === 0) return null as string | null;
      await MedicalRecord.saveChildren(client, id, input, updatedBy, {
        labResults: has('labResults'),
        prescription: has('prescription'),
        expenses: has('expenses'),
        extras: ['followUpDate', 'details', 'recordType', 'examinationDate', 'medicalFacility'].some((k) => has(k as keyof MedicalRecordInput)),
      });
      return id;
    }).then((recordId) => (recordId ? MedicalRecord.findById(recordId) : null));
  }

  /** Xoá bệnh án cùng đơn thuốc; khoản chi được giữ lại trong thống kê nhưng gỡ liên kết. */
  static async delete(id: string): Promise<boolean> {
    let deleted = false;
    await withTransaction(async (client) => {
      await MedicalExpense.unlinkRecord(client, id);
      await Prescription.deleteByRecord(client, id);
      const result = await client.query('DELETE FROM medical_records WHERE id = $1', [id]);
      deleted = (result.rowCount ?? 0) > 0;
      return id;
    });
    return deleted;
  }

  /** Đọc ảnh giấy tờ y tế bằng AI và trả về các trường bóc tách để điền sẵn vào form bệnh án. */
  static scanDocument(image: OCRScanParams) {
    return scanMedicalDocumentImage(image);
  }

  /** Lưu các phần con của bệnh án theo những phần được gửi lên. */
  private static async saveChildren(
    client: PoolClient,
    id: string,
    input: MedicalRecordInput,
    userId: string,
    parts: { labResults: boolean; prescription: boolean; expenses: boolean; extras: boolean }
  ): Promise<void> {
    const saved = await client.query(
      `SELECT family_member_id, medical_facility, record_type, preliminary_diagnosis, details,
              to_char(examination_date, 'YYYY-MM-DD') AS examination_date,
              to_char(follow_up_date, 'YYYY-MM-DD') AS follow_up_date
       FROM medical_records WHERE id = $1`,
      [id]
    );
    const row = saved.rows[0];

    if (parts.labResults) await LabResult.replaceForRecord(client, id, LabResult.normalize(input.labResults));

    if (parts.prescription) {
      await Prescription.deleteByRecord(client, id);
      if (input.prescription?.medications?.length) {
        await Prescription.create(client, id, input.prescription, row.examination_date);
      }
    }

    if (parts.expenses) {
      await MedicalExpense.replaceForRecord(
        client,
        { id, familyMemberId: row.family_member_id, examinationDate: row.examination_date, medicalFacility: row.medical_facility },
        input.expenses || []
      );
    }

    if (parts.extras) {
      await MedicalRecord.syncFollowUpReminder(client, id, row, userId);
      await MedicalRecord.syncVaccination(client, id, row);
    }
  }

  /** Lịch nhắc tái khám (hoặc tiêm mũi tiếp theo) gắn với bệnh án theo ngày hẹn. */
  private static async syncFollowUpReminder(client: PoolClient, id: string, row: DbRow, userId: string): Promise<void> {
    // Lịch nhắc uống thuốc cũng gắn với bệnh án nhưng do app đồng bộ theo đơn thuốc, không xoá ở đây.
    await client.query(`DELETE FROM reminders WHERE medical_record_id = $1 AND reminder_type <> 'medication'`, [id]);
    if (!row.follow_up_date || row.follow_up_date < todayString()) return;
    const isVaccination = row.record_type === 'vaccination';
    const vaccine: RecordDetails['vaccine'] = row.details?.vaccine;
    const title = isVaccination && vaccine?.name
      ? `Tiêm ${vaccine.name} mũi ${(vaccine.doseOrder || 1) + 1} tại ${row.medical_facility}`
      : `Tái khám tại ${row.medical_facility}`;
    const notes = isVaccination
      ? 'Mang theo sổ/phiếu tiêm chủng.'
      : [row.preliminary_diagnosis ? `Chẩn đoán: ${row.preliminary_diagnosis}` : '', 'Mang theo sổ khám bệnh, đơn thuốc cũ và thẻ BHYT.']
          .filter(Boolean)
          .join(' • ');
    await client.query(
      `INSERT INTO reminders (
         family_member_id, created_by, reminder_type, title, notes, frequency_type, reminder_times,
         start_date, end_date, medical_record_id
       ) VALUES ($1, $2, $3, $4, $5, 'none', ARRAY['07:30:00']::time[], $6, $6, $7)`,
      [row.family_member_id, userId, isVaccination ? 'vaccination' : 'appointment', title.slice(0, 200), notes, row.follow_up_date, id]
    );
  }

  /** Phiếu tiêm chủng: đánh dấu mũi đã tiêm trong Sổ tiêm chủng; bỏ phiếu thì trả mũi về trạng thái cũ. */
  private static async syncVaccination(client: PoolClient, id: string, row: DbRow): Promise<void> {
    const MARK = 'Ghi nhận từ bệnh án';
    const vaccine: RecordDetails['vaccine'] = row.details?.vaccine;
    const linked = await client.query(`SELECT id, notes FROM vaccine_schedules WHERE medical_record_id = $1`, [id]);

    if (row.record_type !== 'vaccination' || !vaccine?.name) {
      for (const dose of linked.rows) {
        if (String(dose.notes || '').startsWith(MARK)) {
          await client.query(`DELETE FROM vaccine_schedules WHERE id = $1`, [dose.id]);
        } else {
          await client.query(
            `UPDATE vaccine_schedules SET status = 'upcoming', administered_date = NULL, medical_record_id = NULL,
               updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
            [dose.id]
          );
        }
      }
      return;
    }

    const doseOrder = vaccine.doseOrder || 1;
    const notes = `${MARK}${vaccine.reaction ? ` • Phản ứng sau tiêm: ${vaccine.reaction}` : ''}`;
    const facility = String(row.medical_facility).slice(0, 200);
    let targetId: string | null = linked.rows[0]?.id || null;
    if (!targetId) {
      // Ưu tiên mũi đang chờ tiêm có sẵn trong lịch (cùng bệnh / vắc-xin, cùng thứ tự mũi)
      const pending = await client.query(
        `SELECT id FROM vaccine_schedules
         WHERE family_member_id = $1 AND dose_order = $2 AND medical_record_id IS NULL
           AND status NOT IN ('completed', 'skipped')
           AND (disease_prevented ILIKE $3 OR vaccine_name ILIKE $4)
         ORDER BY scheduled_date ASC NULLS LAST LIMIT 1`,
        [row.family_member_id, doseOrder, `%${vaccine.disease || vaccine.name}%`, `%${vaccine.name}%`]
      );
      targetId = pending.rows[0]?.id || null;
    }

    if (targetId) {
      await client.query(
        `UPDATE vaccine_schedules
         SET status = 'completed', administered_date = $2, administered_location = $3,
             batch_number = COALESCE($4, batch_number), medical_record_id = $5, updated_at = CURRENT_TIMESTAMP,
             notes = CASE WHEN notes IS NULL OR notes LIKE '${MARK}%' THEN $6 ELSE notes END
         WHERE id = $1`,
        [targetId, row.examination_date, facility, vaccine.lotNumber || null, id, notes]
      );
    } else {
      await client.query(
        `INSERT INTO vaccine_schedules (
           family_member_id, vaccine_name, disease_prevented, dose_order, dose_name, target_age_group,
           scheduled_date, status, administered_date, administered_location, batch_number, notes, medical_record_id
         ) VALUES ($1, $2, $3, $4, $5, 'Theo chỉ định', $6, 'completed', $6, $7, $8, $9, $10)`,
        [row.family_member_id, vaccine.name, vaccine.disease || vaccine.name, doseOrder, `Mũi ${doseOrder}`, row.examination_date, facility, vaccine.lotNumber || null, notes, id]
      );
    }
  }
}
