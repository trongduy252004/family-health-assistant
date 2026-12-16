import { pool } from '../config/db';
import { checkDoseInterval, findVaccineIntervalRule, formatIntervalDays } from '../utils/vaccineIntervalRules';
import { DateString, DbRow, toDateString, todayString } from './base';
import { VaccineScheduleCatalog } from './VaccineScheduleCatalog';
import { FamilyMember } from './FamilyMember';
import { MedicalRecord } from './MedicalRecord';

export type VaccineStatus = 'scheduled' | 'upcoming' | 'overdue' | 'completed' | 'skipped';

export type VaccineShotInput = {
  status?: 'completed' | 'skipped' | 'scheduled';
  administeredDate?: DateString | null;
  administeredLocation?: string | null;
  batchNumber?: string | null;
  notes?: string | null;
  vaccineName?: string | null;
};

export type CustomVaccineInput = {
  familyMemberId: string;
  vaccineName: string;
  diseasePrevented?: string;
  doseName?: string;
  doseOrder?: number;
  targetAgeGroup?: string;
  scheduledDate?: DateString;
  administeredDate?: DateString;
  administeredLocation?: string;
  batchNumber?: string;
  notes?: string;
  status?: VaccineStatus;
  applyToAll?: boolean;
  memberIds?: string[];
  checkInterval?: boolean;
  /** Mũi mẫu của danh mục chuẩn được ghi nhận lần đầu: giữ liên kết để không thành mũi tự tạo. */
  catalogTemplateId?: string;
};

/** Thông tin bảo vệ của vắc-xin, trả về khi thêm mũi. */
export type ProtectionInfo = { label: string; protection: string; boosterText?: string; minIntervalText: string; scheduleText?: string };

export class DoseIntervalError extends Error {
  constructor(message: string, readonly requiredDays?: number, readonly earliestValidDate?: string) {
    super(message);
  }
}

const DAY_MS = 24 * 60 * 60 * 1000;
const normDisease = (value?: string | null) => String(value || '').normalize('NFC').trim().toLowerCase();

/** Một mũi tiêm trong sổ tiêm chủng của một thành viên (bảng vaccine_schedules). */
export class VaccineSchedule {
  protected id: string; // id UUID (khoá chính, tự sinh)
  protected familyMember: FamilyMember | null; // family_member_id → family_members.id
  protected medicalRecord: MedicalRecord | null; // medical_record_id → medical_records.id (phiếu tiêm, có thể trống)
  protected catalogTemplate: VaccineScheduleCatalog | null; // catalog_template_id → vaccine_schedule_catalog.id (trống = mũi tự thêm)
  protected vaccineName: string;
  protected diseasePrevented: string | null;
  protected doseOrder: number;
  protected doseName: string | null;
  protected targetAgeMonths: number | null;
  protected targetAgeGroup: string | null;
  protected scheduledDate: DateString | null;
  protected status: VaccineStatus;
  protected administeredDate: DateString | null;
  protected administeredLocation: string | null;
  protected batchNumber: string | null;
  protected notes: string | null;
  protected advanceAlertDays: number | null;
  protected recurrenceMonths: number | null;
  protected createdAt: Date | null;
  protected updatedAt: Date | null;

  constructor();
  constructor(
    familyMember: FamilyMember | null,
    medicalRecord: MedicalRecord | null,
    catalogTemplate: VaccineScheduleCatalog | null,
    vaccineName: string,
    diseasePrevented: string | null,
    doseOrder: number,
    doseName: string | null,
    targetAgeMonths: number | null,
    targetAgeGroup: string | null,
    scheduledDate: DateString | null,
    status: VaccineStatus,
    administeredDate: DateString | null,
    administeredLocation: string | null,
    batchNumber: string | null,
    notes: string | null,
    advanceAlertDays: number | null,
    recurrenceMonths: number | null,
    createdAt: Date | null,
    updatedAt: Date | null
  );
  constructor(
    familyMember: FamilyMember | null = null,
    medicalRecord: MedicalRecord | null = null,
    catalogTemplate: VaccineScheduleCatalog | null = null,
    vaccineName = '',
    diseasePrevented: string | null = null,
    doseOrder = 1,
    doseName: string | null = null,
    targetAgeMonths: number | null = null,
    targetAgeGroup: string | null = null,
    scheduledDate: DateString | null = null,
    status: VaccineStatus = 'scheduled',
    administeredDate: DateString | null = null,
    administeredLocation: string | null = null,
    batchNumber: string | null = null,
    notes: string | null = null,
    advanceAlertDays: number | null = null,
    recurrenceMonths: number | null = null,
    createdAt: Date | null = null,
    updatedAt: Date | null = null
  ) {
    this.id = '';
    this.familyMember = familyMember;
    this.medicalRecord = medicalRecord;
    this.catalogTemplate = catalogTemplate;
    this.vaccineName = vaccineName;
    this.diseasePrevented = diseasePrevented;
    this.doseOrder = doseOrder;
    this.doseName = doseName;
    this.targetAgeMonths = targetAgeMonths;
    this.targetAgeGroup = targetAgeGroup;
    this.scheduledDate = scheduledDate;
    this.status = status;
    this.administeredDate = administeredDate;
    this.administeredLocation = administeredLocation;
    this.batchNumber = batchNumber;
    this.notes = notes;
    this.advanceAlertDays = advanceAlertDays;
    this.recurrenceMonths = recurrenceMonths;
    this.createdAt = createdAt;
    this.updatedAt = updatedAt;
  }

  /** Ánh xạ một dòng của bảng vaccine_schedules (kèm tên thành viên nếu có JOIN) thành đối tượng. */
  static fromRow(row: DbRow): VaccineSchedule {
    const scheduledDate = toDateString(row.scheduled_date);
    const shot = new VaccineSchedule(
      row.family_member_id ? FamilyMember.fromRow({ id: row.family_member_id, display_name: row.member_name ?? null }) : null,
      row.medical_record_id ? MedicalRecord.fromRow({ id: row.medical_record_id }) : null,
      row.catalog_template_id ? VaccineScheduleCatalog.fromRow({ id: row.catalog_template_id }) : null,
      row.vaccine_name,
      row.disease_prevented ?? null,
      Number(row.dose_order || 1),
      row.dose_name ?? null,
      row.target_age_months ?? null,
      row.target_age_group ?? null,
      scheduledDate,
      // Mũi chưa tiêm: trạng thái tính lại theo ngày hôm nay
      row.status === 'completed' || row.status === 'skipped' ? row.status : VaccineSchedule.computeStatus(scheduledDate),
      toDateString(row.administered_date),
      row.administered_location ?? null,
      row.batch_number ?? null,
      row.notes ?? null,
      row.advance_alert_days ?? null,
      row.recurrence_months ?? null,
      row.created_at ?? null,
      row.updated_at ?? null
    );
    shot.id = row.id;
    return shot;
  }

  getId(): string {
    return this.id;
  }

  getFamilyMemberId(): string {
    return this.familyMember?.getId() ?? '';
  }

  getDisease(): string {
    return normDisease(this.diseasePrevented || this.vaccineName);
  }

  /** Mũi do người dùng tự thêm (không lấy từ lịch tiêm chuẩn). */
  isCustom(): boolean {
    return !this.catalogTemplate;
  }

  isFromCatalog(): boolean {
    return !this.isCustom();
  }

  getStatus(): VaccineStatus {
    return this.status;
  }

  getFamilyMember(): FamilyMember | null {
    return this.familyMember;
  }

  getMedicalRecord(): MedicalRecord | null {
    return this.medicalRecord;
  }

  getCatalogTemplate(): VaccineScheduleCatalog | null {
    return this.catalogTemplate;
  }

  toJSON() {
    return {
      id: this.id,
      familyMemberId: this.familyMember?.getId(),
      medicalRecordId: this.medicalRecord?.getId() ?? null,
      catalogTemplateId: this.catalogTemplate?.getId() ?? null,
      vaccineName: this.vaccineName,
      diseasePrevented: this.diseasePrevented,
      doseOrder: this.doseOrder,
      doseName: this.doseName,
      targetAgeMonths: this.targetAgeMonths,
      targetAgeGroup: this.targetAgeGroup,
      scheduledDate: this.scheduledDate,
      status: this.status,
      administeredDate: this.administeredDate,
      administeredLocation: this.administeredLocation,
      batchNumber: this.batchNumber,
      notes: this.notes,
      advanceAlertDays: this.advanceAlertDays,
      recurrenceMonths: this.recurrenceMonths,
      isCustom: this.isCustom(),
      memberName: this.familyMember?.getDisplayName() ?? null,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }

  // ---------------------------------------------------------------------------
  // Quy tắc ngày tiêm
  // ---------------------------------------------------------------------------

  /** Quá hạn nếu đã qua ngày, sắp đến nếu trong 30 ngày tới. */
  static computeStatus(scheduledDate?: string | null): 'overdue' | 'upcoming' | 'scheduled' {
    if (!scheduledDate) return 'scheduled';
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const date = new Date(scheduledDate);
    if (isNaN(date.getTime())) return 'scheduled';
    date.setHours(0, 0, 0, 0);
    if (date < today) return 'overdue';
    return (date.getTime() - today.getTime()) / DAY_MS <= 30 ? 'upcoming' : 'scheduled';
  }

  /** Cộng tháng (giữ ngày trong tháng, không vượt quá cuối tháng) rồi cộng thêm ngày. */
  static addMonths(date: DateString, months: number, days = 0): DateString {
    const [y, m, d] = date.slice(0, 10).split('-').map(Number);
    const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay) + days)).toISOString().slice(0, 10);
  }

  /** Vắc-xin tiêm theo chỉ định / sau phơi nhiễm, không có tuổi tiêm cố định. */
  static isNonRoutine(disease?: string | null, ageGroup?: string | null): boolean {
    const d = normDisease(disease);
    const g = normDisease(ageGroup);
    return ['dại', 'thương hàn', 'tả'].some((k) => d.includes(k)) || g.includes('phơi nhiễm') || g.includes('chỉ định');
  }

  // ---------------------------------------------------------------------------
  // Truy vấn
  // ---------------------------------------------------------------------------

  static async findById(id: string): Promise<VaccineSchedule | null> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
    const result = await pool.query('SELECT * FROM vaccine_schedules WHERE id = $1', [id]);
    return result.rows[0] ? VaccineSchedule.fromRow(result.rows[0]) : null;
  }

  /** Sổ tiêm của một thành viên, bỏ các bệnh phác đồ chuẩn người dùng đã ẩn. */
  static async findByMember(familyMemberId: string, hiddenDiseases: string[] = []): Promise<VaccineSchedule[]> {
    const result = await pool.query(
      `SELECT vs.*, fm.display_name AS member_name
       FROM vaccine_schedules vs JOIN family_members fm ON fm.id = vs.family_member_id
       WHERE vs.family_member_id = $1
       ORDER BY vs.target_age_months ASC, vs.scheduled_date ASC`,
      [familyMemberId]
    );
    const hidden = new Set(hiddenDiseases.map(normDisease));
    return result.rows.map((row) => VaccineSchedule.fromRow(row)).filter((shot) => shot.isCustom() || !hidden.has(shot.getDisease()));
  }

  /** Tối đa 10 mũi chưa tiêm đến hạn trong 30 ngày tới của cả gia đình (widget trang chủ). */
  static async findUpcomingForFamily(familyId: string): Promise<VaccineSchedule[]> {
    const result = await pool.query(
      `SELECT vs.*, fm.display_name AS member_name
       FROM vaccine_schedules vs JOIN family_members fm ON fm.id = vs.family_member_id
       WHERE fm.family_id = $1
         AND NOT (lower(trim(COALESCE(vs.disease_prevented, vs.vaccine_name))) = ANY (SELECT lower(trim(d)) FROM unnest(fm.vaccine_hidden_diseases) d))
         AND vs.status IN ('upcoming', 'overdue', 'scheduled')
         AND vs.scheduled_date <= CURRENT_DATE + INTERVAL '30 days'
       ORDER BY vs.scheduled_date ASC LIMIT 10`,
      [familyId]
    );
    return result.rows.map((row) => VaccineSchedule.fromRow(row));
  }

  // ---------------------------------------------------------------------------
  // Ghi dữ liệu
  // ---------------------------------------------------------------------------

  private static async insert(values: Record<string, unknown>): Promise<VaccineSchedule> {
    const columns = Object.keys(values);
    const result = await pool.query(
      `INSERT INTO vaccine_schedules (${columns.join(', ')}) VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`,
      Object.values(values)
    );
    return VaccineSchedule.fromRow(result.rows[0]);
  }

  /**
   * Sinh lịch tiêm theo ngày sinh từ danh mục chuẩn. Mũi đã tiêm / bỏ qua được giữ nguyên;
   * chỉ mũi 1 của vắc-xin tiêm theo tuổi có ngày dự kiến (mũi sau tính khi tiêm mũi trước).
   */
  static async generateForMember(familyMemberId: string, birthDate: DateString): Promise<{ created: VaccineSchedule[]; preservedCount: number }> {
    const templates = await VaccineScheduleCatalog.findActive();
    if (!templates.length) throw new Error('Danh mục lịch tiêm chuẩn trong database chưa được khởi tạo.');

    const done = await pool.query(
      `SELECT vaccine_name, disease_prevented, dose_order, target_age_group FROM vaccine_schedules
       WHERE family_member_id = $1 AND status IN ('completed', 'skipped')`,
      [familyMemberId]
    );
    const preserved = new Set(
      done.rows.flatMap((r) => [r.vaccine_name, r.disease_prevented].map((name) => `${name}__${r.dose_order}__${r.target_age_group || ''}`))
    );
    await pool.query(`DELETE FROM vaccine_schedules WHERE family_member_id = $1 AND status NOT IN ('completed', 'skipped')`, [familyMemberId]);

    const created: VaccineSchedule[] = [];
    for (const t of templates) {
      if (preserved.has(`${t.getDiseaseName()}__${t.getDoseOrder()}__${t.getTargetAgeGroup() || ''}`)) continue;
      const hasFixedDate = !VaccineSchedule.isNonRoutine(t.getDiseaseName(), t.getTargetAgeGroup()) && t.getDoseOrder() === 1;
      const scheduledDate = hasFixedDate ? VaccineSchedule.addMonths(birthDate, t.getTargetAgeMonths(), t.getTargetAgeDays()) : null;
      created.push(
        await VaccineSchedule.insert({
          family_member_id: familyMemberId,
          vaccine_name: t.getDiseaseName(),
          disease_prevented: t.getDiseaseName(),
          dose_order: t.getDoseOrder(),
          dose_name: t.getDoseName(),
          target_age_months: t.getTargetAgeMonths(),
          target_age_group: t.getTargetAgeGroup(),
          scheduled_date: scheduledDate,
          status: VaccineSchedule.computeStatus(scheduledDate),
          advance_alert_days: t.getAdvanceAlertDays(),
          recurrence_months: t.getRecurrenceMonths() || null,
          catalog_template_id: t.getId(),
        })
      );
    }
    return { created, preservedCount: preserved.size };
  }

  /**
   * Ghi nhận đã tiêm / bỏ qua. Khi đã tiêm: mũi tiếp theo được hẹn theo khoảng cách tuổi giữa hai mũi,
   * và vắc-xin nhắc định kỳ sinh thêm mũi nhắc.
   */
  async recordShot(input: VaccineShotInput): Promise<VaccineSchedule> {
    const status = input.status || 'completed';
    const done = status === 'completed';
    const administeredDate = done ? input.administeredDate || todayString() : null;
    if (administeredDate && new Date(administeredDate).getTime() > Date.now() + DAY_MS) {
      throw new RangeError('Ngày tiêm thực tế không thể ở tương lai.');
    }

    const result = await pool.query(
      `UPDATE vaccine_schedules SET status = $1, administered_date = $2, administered_location = $3, batch_number = $4,
         notes = $5, vaccine_name = COALESCE($6, vaccine_name), updated_at = CURRENT_TIMESTAMP
       WHERE id = $7 RETURNING *`,
      [
        status,
        administeredDate,
        done ? input.administeredLocation || this.administeredLocation : null,
        done ? input.batchNumber || this.batchNumber : null,
        done ? input.notes || this.notes : null,
        input.vaccineName || null,
        this.id,
      ]
    );
    if (!done || !administeredDate) return VaccineSchedule.fromRow(result.rows[0]);

    const nextOrder = this.doseOrder + 1;
    const next = await pool.query(
      `SELECT id, target_age_months FROM vaccine_schedules
       WHERE family_member_id = $1 AND (vaccine_name = $2 OR disease_prevented = $3) AND dose_order = $4 AND status <> 'completed'
       ORDER BY id ASC LIMIT 1`,
      [this.getFamilyMemberId(), this.vaccineName, this.diseasePrevented, nextOrder]
    );
    if (next.rows[0]) {
      const currentMonths = Number(this.targetAgeMonths || 0);
      const gapMonths = Math.max(1, Number(next.rows[0].target_age_months || currentMonths + 1) - currentMonths);
      const nextDate = VaccineSchedule.addMonths(administeredDate, gapMonths);
      await pool.query('UPDATE vaccine_schedules SET scheduled_date = $1, status = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3', [
        nextDate,
        VaccineSchedule.computeStatus(nextDate),
        next.rows[0].id,
      ]);
    }

    if (this.recurrenceMonths && this.recurrenceMonths > 0) {
      const booster = await pool.query(
        `SELECT 1 FROM vaccine_schedules
         WHERE family_member_id = $1 AND vaccine_name = $2 AND dose_order = $3 AND target_age_group IS NOT DISTINCT FROM $4 LIMIT 1`,
        [this.getFamilyMemberId(), this.vaccineName, nextOrder, this.targetAgeGroup]
      );
      if (!booster.rows.length) {
        const boosterDate = VaccineSchedule.addMonths(administeredDate, this.recurrenceMonths);
        await VaccineSchedule.insert({
          family_member_id: this.getFamilyMemberId(),
          vaccine_name: this.vaccineName,
          disease_prevented: this.diseasePrevented,
          dose_order: nextOrder,
          dose_name: 'Mũi nhắc định kỳ',
          target_age_months: this.targetAgeMonths,
          target_age_group: this.targetAgeGroup,
          scheduled_date: boosterDate,
          status: VaccineSchedule.computeStatus(boosterDate),
          advance_alert_days: this.advanceAlertDays,
          recurrence_months: this.recurrenceMonths,
        });
      }
    }
    return VaccineSchedule.fromRow(result.rows[0]);
  }

  /** Báo lỗi DoseIntervalError nếu mũi mới quá gần mũi trước của cùng bệnh. */
  static async ensureDoseInterval(familyMemberId: string, disease: string, vaccineName: string, date: DateString, doseOrder?: number): Promise<void> {
    const rule = findVaccineIntervalRule(disease, vaccineName);
    const existing = await pool.query(
      `SELECT id, dose_order, dose_name, status, TO_CHAR(COALESCE(administered_date, scheduled_date), 'YYYY-MM-DD') AS dose_date
       FROM vaccine_schedules
       WHERE family_member_id = $1 AND (disease_prevented ILIKE $2 OR vaccine_name ILIKE $2)
         AND (status = 'completed' OR administered_date IS NOT NULL OR target_age_group IN ('Theo chỉ định', 'Cả gia đình'))`,
      [familyMemberId, `%${disease}%`]
    );
    const doses = existing.rows
      .filter((r) => r.dose_date)
      .map((r) => ({ id: r.id, doseOrder: Number(r.dose_order) || 1, doseName: r.dose_name, date: r.dose_date, status: r.status }));
    const check = checkDoseInterval(rule, doses, date, doseOrder && doseOrder > 0 ? doseOrder : existing.rows.length + 1);
    if (!check.ok) throw new DoseIntervalError(check.message || 'Khoảng cách giữa hai mũi quá ngắn.', check.requiredDays, check.earliestValidDate);
  }

  static protectionInfo(disease: string, vaccineName: string): ProtectionInfo | null {
    const rule = findVaccineIntervalRule(disease, vaccineName);
    if (!rule) return null;
    return {
      label: rule.label,
      protection: rule.protection,
      boosterText: rule.boosterText,
      minIntervalText: formatIntervalDays(rule.minIntervalsDays[0]),
      scheduleText: rule.scheduleText,
    };
  }

  /**
   * Thêm mũi ngoài phác đồ cho thành viên chính (có thể đã tiêm) và cùng lúc hẹn mũi đó cho các thành viên khác.
   * Bệnh được thêm sẽ không còn bị ẩn trong sổ tiêm của những người này.
   */
  static async addCustom(input: CustomVaccineInput, memberIds: string[]): Promise<VaccineSchedule> {
    const vaccineName = input.vaccineName.trim();
    const disease = input.diseasePrevented?.trim() || vaccineName;
    const scheduledDate = input.scheduledDate || input.administeredDate || todayString();
    let primary: VaccineSchedule | null = null;
    let catalogTemplateId: string | null = null;
    let catalogAgeMonths: number | null = null;
    if (input.catalogTemplateId && /^[0-9a-f-]{36}$/i.test(input.catalogTemplateId)) {
      const found = await pool.query('SELECT id, target_age_months FROM vaccine_schedule_catalog WHERE id = $1', [input.catalogTemplateId]);
      catalogTemplateId = found.rows[0]?.id ?? null;
      catalogAgeMonths = found.rows[0]?.target_age_months ?? null;
    }

    for (const memberId of memberIds) {
      const isPrimary = memberId === input.familyMemberId;
      let doseOrder = Number(input.doseOrder);
      if (!(doseOrder > 0)) {
        const next = await pool.query(
          `SELECT COALESCE(MAX(dose_order), 0) + 1 AS next_order FROM vaccine_schedules
           WHERE family_member_id = $1 AND (disease_prevented ILIKE $2 OR vaccine_name ILIKE $2)`,
          [memberId, `%${disease}%`]
        );
        doseOrder = Number(next.rows[0].next_order) || 1;
      }
      const shot = await VaccineSchedule.insert({
        family_member_id: memberId,
        vaccine_name: vaccineName,
        disease_prevented: disease,
        dose_order: doseOrder,
        dose_name: input.doseName?.trim() || 'Mũi tiêm bổ sung',
        target_age_group: input.targetAgeGroup?.trim() || (input.applyToAll ? 'Cả gia đình' : 'Theo chỉ định'),
        scheduled_date: scheduledDate,
        status: isPrimary ? input.status || (input.administeredDate ? 'completed' : 'scheduled') : VaccineSchedule.computeStatus(scheduledDate),
        administered_date: isPrimary ? input.administeredDate || null : null,
        administered_location: isPrimary ? input.administeredLocation?.trim() || null : null,
        batch_number: isPrimary ? input.batchNumber?.trim() || null : null,
        notes: isPrimary ? input.notes?.trim() || null : 'Mũi tiêm đăng ký chung cho gia đình',
        ...(isPrimary && catalogTemplateId
          ? { catalog_template_id: catalogTemplateId, target_age_months: catalogAgeMonths }
          : {}),
      });
      if (isPrimary) primary = shot;
      await pool.query(
        `UPDATE family_members SET vaccine_hidden_diseases = ARRAY(SELECT d FROM unnest(vaccine_hidden_diseases) d WHERE lower(trim(d)) <> $2)
         WHERE id = $1`,
        [memberId, normDisease(disease)]
      );
    }
    return primary!;
  }

  /** Mũi của phác đồ chuẩn đã tiêm thì không được xoá. */
  canBeDeleted(): boolean {
    return this.isCustom() || this.status !== 'completed';
  }

  static async delete(id: string): Promise<void> {
    await pool.query('DELETE FROM vaccine_schedules WHERE id = $1', [id]);
  }

  /** Lưu danh sách bệnh (phác đồ chuẩn) người dùng không muốn theo dõi. */
  static async setHiddenDiseases(familyMemberId: string, diseases: string[]): Promise<string[]> {
    const hidden = Array.from(new Set(diseases.map((d) => normDisease(String(d))).filter(Boolean))).slice(0, 200);
    await pool.query('UPDATE family_members SET vaccine_hidden_diseases = $1 WHERE id = $2', [hidden, familyMemberId]);
    return hidden;
  }
}
