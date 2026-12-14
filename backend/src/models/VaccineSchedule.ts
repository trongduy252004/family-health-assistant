import { pool } from '../config/db';
import { checkDoseInterval, findVaccineIntervalRule, formatIntervalDays } from '../utils/vaccineIntervalRules';
import { DateString, DbRow, toDateString, todayString } from './base';
import { VaccineScheduleCatalog } from './VaccineScheduleCatalog';
import type { FamilyMember } from './FamilyMember';
import type { MedicalRecord } from './MedicalRecord';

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

/** Một mũi tiêm trong sổ tiêm chủng của một thành viên. */
export class VaccineSchedule {
  private id: string;
  private familyMemberId: string;
  private familyMember: FamilyMember | null;
  private medicalRecordId: string | null;
  private medicalRecord: MedicalRecord | null;
  private catalogTemplateId: string | null;
  private catalogTemplate: VaccineScheduleCatalog | null;
  private vaccineName: string;
  private diseasePrevented: string | null;
  private doseOrder: number;
  private doseName: string | null;
  private targetAgeMonths: number | null;
  private targetAgeGroup: string | null;
  private scheduledDate: DateString | null;
  private status: VaccineStatus;
  private administeredDate: DateString | null;
  private administeredLocation: string | null;
  private batchNumber: string | null;
  private notes: string | null;
  private advanceAlertDays: number | null;
  private recurrenceMonths: number | null;
  private isCustom: boolean;
  private memberName: string | null;
  private createdAt: Date | null;
  private updatedAt: Date | null;

  constructor(row: DbRow) {
    this.id = row.id;
    this.familyMemberId = row.family_member_id;
    this.familyMember = row.family_member ?? null;
    this.medicalRecordId = row.medical_record_id ?? null;
    this.medicalRecord = row.medical_record ?? null;
    this.catalogTemplateId = row.catalog_template_id ?? null;
    this.catalogTemplate = row.catalog_template ?? null;
    this.vaccineName = row.vaccine_name;
    this.diseasePrevented = row.disease_prevented ?? null;
    this.doseOrder = Number(row.dose_order || 1);
    this.doseName = row.dose_name ?? null;
    this.targetAgeMonths = row.target_age_months ?? null;
    this.targetAgeGroup = row.target_age_group ?? null;
    this.scheduledDate = toDateString(row.scheduled_date);
    this.administeredDate = toDateString(row.administered_date);
    this.administeredLocation = row.administered_location ?? null;
    this.batchNumber = row.batch_number ?? null;
    this.notes = row.notes ?? null;
    this.advanceAlertDays = row.advance_alert_days ?? null;
    this.recurrenceMonths = row.recurrence_months ?? null;
    this.isCustom = !this.catalogTemplateId;
    this.memberName = row.member_name ?? null;
    this.createdAt = row.created_at ?? null;
    this.updatedAt = row.updated_at ?? null;
    // Mũi chưa tiêm: trạng thái tính lại theo ngày hôm nay
    this.status = row.status === 'completed' || row.status === 'skipped' ? row.status : VaccineSchedule.computeStatus(this.scheduledDate);
  }

  getFamilyMemberId(): string {
    return this.familyMemberId;
  }

  getDisease(): string {
    return normDisease(this.diseasePrevented || this.vaccineName);
  }

  isFromCatalog(): boolean {
    return !this.isCustom;
  }

  getStatus(): VaccineStatus {
    return this.status;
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

  getCatalogTemplate(): VaccineScheduleCatalog | null {
    return this.catalogTemplate;
  }

  setCatalogTemplate(template: VaccineScheduleCatalog | null): void {
    this.catalogTemplate = template;
  }

  toJSON() {
    const { familyMember, medicalRecord, catalogTemplate, ...data } = this;
    return data;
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
    return result.rows[0] ? new VaccineSchedule(result.rows[0]) : null;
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
    return result.rows.map((row) => new VaccineSchedule(row)).filter((shot) => shot.isCustom || !hidden.has(shot.getDisease()));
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
    return result.rows.map((row) => new VaccineSchedule(row));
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
    return new VaccineSchedule(result.rows[0]);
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
    if (!done || !administeredDate) return new VaccineSchedule(result.rows[0]);

    const nextOrder = this.doseOrder + 1;
    const next = await pool.query(
      `SELECT id, target_age_months FROM vaccine_schedules
       WHERE family_member_id = $1 AND (vaccine_name = $2 OR disease_prevented = $3) AND dose_order = $4 AND status <> 'completed'
       ORDER BY id ASC LIMIT 1`,
      [this.familyMemberId, this.vaccineName, this.diseasePrevented, nextOrder]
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
        [this.familyMemberId, this.vaccineName, nextOrder, this.targetAgeGroup]
      );
      if (!booster.rows.length) {
        const boosterDate = VaccineSchedule.addMonths(administeredDate, this.recurrenceMonths);
        await VaccineSchedule.insert({
          family_member_id: this.familyMemberId,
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
    return new VaccineSchedule(result.rows[0]);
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
    return this.isCustom || this.status !== 'completed';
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
