import { pool } from '../config/db';
import { DateString, DbRow, toDateString } from './base';
import { ReminderLog } from './ReminderLog';
import type { FamilyMember } from './FamilyMember';
import type { MedicalRecord } from './MedicalRecord';
import type { User } from './User';

export const REMINDER_TYPES = ['medication', 'lab_test', 'appointment', 'checkup', 'vital_check', 'vaccination', 'buy_medicine', 'other'] as const;
export const FREQUENCY_TYPES = ['none', 'daily', 'weekly', 'monthly', 'custom'] as const;
export type ReminderType = (typeof REMINDER_TYPES)[number];
export type FrequencyType = (typeof FREQUENCY_TYPES)[number];

export type ReminderInput = {
  familyMemberId: string;
  reminderType: ReminderType;
  title: string;
  notes?: string | null;
  customTypeLabel?: string;
  frequencyType: FrequencyType;
  reminderTimes: string[];
  customDays?: number[];
  startDate?: string | null;
  endDate?: string | null;
  medicalRecordId?: string | null;
  isActive?: boolean;
};

/** Ngày "dd/mm/yyyy" hoặc "yyyy-mm-dd" → "yyyy-mm-dd"; "Hôm nay" hay chuỗi rỗng → null. */
const parseDate = (value?: string | null): DateString | null => {
  const text = String(value ?? '').trim();
  const dmy = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  const ymd = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (ymd) return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
  return null;
};

const parseCustomDays = (days: unknown): number[] | null => {
  if (!Array.isArray(days)) return null;
  const valid = days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  return valid.length ? Array.from(new Set(valid)) : null;
};

const buildNotes = (notes?: string | null, customTypeLabel?: string): string | null =>
  (customTypeLabel ? `[Loại: ${customTypeLabel}] ${notes || ''}` : notes || '').trim() || null;

/** Lịch nhắc (uống thuốc, tái khám, tiêm chủng, đo chỉ số...). */
export class Reminder {
  private id: string;
  private familyMemberId: string;
  private familyMember: FamilyMember | null;
  private createdBy: string | null;
  private creator: User | null;
  private medicalRecordId: string | null;
  private medicalRecord: MedicalRecord | null;
  private reminderType: ReminderType;
  private title: string;
  private notes: string | null;
  private frequencyType: FrequencyType;
  private reminderTimes: string[];
  private customDays: number[] | null;
  private startDate: DateString | null;
  private endDate: DateString | null;
  private isActive: boolean;
  private createdAt: Date | null;
  private creatorName: string | null;
  private recentLogs: ReminderLog[];

  constructor(row: DbRow) {
    this.id = row.id;
    this.familyMemberId = row.family_member_id;
    this.familyMember = row.family_member ?? null;
    this.createdBy = row.created_by ?? null;
    this.creator = row.creator ?? null;
    this.medicalRecordId = row.medical_record_id ?? null;
    this.medicalRecord = row.medical_record ?? null;
    this.reminderType = row.reminder_type;
    this.title = row.title;
    this.notes = row.notes ?? null;
    this.frequencyType = row.frequency_type;
    this.reminderTimes = row.reminder_times || [];
    this.customDays = row.custom_days ?? null;
    this.startDate = toDateString(row.start_date);
    this.endDate = toDateString(row.end_date);
    this.isActive = row.is_active !== false;
    this.createdAt = row.created_at ?? null;
    this.creatorName = row.creator_name ?? null;
    this.recentLogs = (row.recent_logs || []).map((log: DbRow) => new ReminderLog(log));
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

  getCreator(): User | null {
    return this.creator;
  }

  setCreator(creator: User | null): void {
    this.creator = creator;
  }

  getMedicalRecord(): MedicalRecord | null {
    return this.medicalRecord;
  }

  setMedicalRecord(record: MedicalRecord | null): void {
    this.medicalRecord = record;
  }

  getRecentLogs(): ReminderLog[] {
    return this.recentLogs;
  }

  toJSON() {
    const { familyMember, creator, medicalRecord, ...data } = this;
    return data;
  }

  /**
   * Kiểm tra và chuẩn hoá dữ liệu nhập. Khi sửa (isCreate = false) chỉ kiểm tra các trường được gửi lên.
   * Trả về thông báo lỗi, hoặc dữ liệu đã chuẩn hoá.
   */
  static validate(input: Partial<ReminderInput>, isCreate: boolean): string | { start: DateString | null; end: DateString | null; days: number[] | null } {
    if (isCreate && (!input.familyMemberId || !input.reminderType || !input.title || !input.frequencyType || !input.reminderTimes?.length)) {
      return 'Vui lòng cung cấp đầy đủ thông tin: thành viên, loại nhắc nhở, tiêu đề, tần suất và khung giờ nhắc.';
    }
    if (
      (input.reminderType != null && !REMINDER_TYPES.includes(input.reminderType)) ||
      (input.frequencyType != null && !FREQUENCY_TYPES.includes(input.frequencyType))
    ) {
      return 'Loại nhắc nhở hoặc tần suất không hợp lệ.';
    }
    const start = parseDate(input.startDate);
    const end = input.frequencyType === 'none' ? start : parseDate(input.endDate);
    if (start && end && end < start) return 'Ngày kết thúc phải sau hoặc trùng ngày bắt đầu.';
    const days = input.frequencyType === 'custom' ? parseCustomDays(input.customDays) : null;
    if (input.frequencyType === 'custom' && !days) return 'Tần suất tùy chỉnh cần chọn ít nhất 1 ngày trong tuần.';
    return { start, end, days };
  }

  /** Bệnh án gắn với lịch nhắc phải thuộc cùng thành viên. */
  static async isRecordOfMember(medicalRecordId: string, familyMemberId: string): Promise<boolean> {
    const result = await pool.query('SELECT 1 FROM medical_records WHERE id = $1 AND family_member_id = $2', [medicalRecordId, familyMemberId]);
    return result.rows.length > 0;
  }

  static async findById(id: string): Promise<Reminder | null> {
    const result = await pool.query('SELECT * FROM reminders WHERE id = $1', [id]);
    return result.rows[0] ? new Reminder(result.rows[0]) : null;
  }

  /** Lịch nhắc đang bật của một thành viên, kèm nhật ký xác nhận. */
  static async findByMember(familyMemberId: string): Promise<Reminder[]> {
    const result = await pool.query(
      `SELECT r.*, u.full_name AS creator_name,
         COALESCE(json_agg(rl.* ORDER BY rl.action_time DESC, rl.scheduled_time DESC) FILTER (WHERE rl.id IS NOT NULL), '[]'::json) AS recent_logs
       FROM reminders r
       LEFT JOIN users u ON u.id = r.created_by
       LEFT JOIN reminder_logs rl ON rl.reminder_id = r.id
       WHERE r.family_member_id = $1 AND r.is_active = TRUE
       GROUP BY r.id, u.full_name
       ORDER BY r.created_at DESC`,
      [familyMemberId]
    );
    return result.rows.map((row) => new Reminder(row));
  }

  static async create(input: ReminderInput, createdBy: string, schedule: { start: DateString | null; end: DateString | null; days: number[] | null }): Promise<Reminder> {
    const result = await pool.query(
      `INSERT INTO reminders (family_member_id, created_by, reminder_type, title, notes, frequency_type, reminder_times,
         start_date, end_date, custom_days, medical_record_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
      [
        input.familyMemberId,
        createdBy,
        input.reminderType,
        input.title,
        buildNotes(input.notes, input.customTypeLabel),
        input.frequencyType,
        input.reminderTimes,
        schedule.start,
        schedule.end,
        schedule.days,
        input.medicalRecordId || null,
      ]
    );
    return new Reminder(result.rows[0]);
  }

  /**
   * Cập nhật các trường được gửi lên. Đổi tần suất sẽ đặt lại ngày trong tuần;
   * gửi endDate = null (khác 'none') để bỏ ngày kết thúc.
   */
  static async update(
    id: string,
    input: Partial<ReminderInput>,
    schedule: { start: DateString | null; end: DateString | null; days: number[] | null }
  ): Promise<Reminder | null> {
    const freq = input.frequencyType ?? null;
    const clearEnd = Boolean((freq && freq !== 'none' && !input.endDate) || (input.endDate === null && freq !== 'none'));
    const result = await pool.query(
      `UPDATE reminders
       SET reminder_type = COALESCE($1, reminder_type),
           title = COALESCE($2, title),
           notes = COALESCE($3, notes),
           frequency_type = COALESCE($4, frequency_type),
           reminder_times = COALESCE($5, reminder_times),
           is_active = COALESCE($6, is_active),
           start_date = COALESCE($7, start_date),
           end_date = CASE
             WHEN $4 = 'none' THEN COALESCE($7, start_date)
             WHEN $8::date IS NOT NULL THEN $8::date
             WHEN $9 THEN NULL
             ELSE end_date
           END,
           custom_days = CASE WHEN $4 = 'custom' THEN $10 WHEN $4 IS NOT NULL THEN NULL ELSE custom_days END,
           medical_record_id = COALESCE($11, medical_record_id)
       WHERE id = $12 RETURNING *`,
      [
        input.reminderType ?? null,
        input.title ?? null,
        buildNotes(input.notes, input.customTypeLabel),
        freq,
        input.reminderTimes ?? null,
        input.isActive ?? null,
        schedule.start,
        schedule.end,
        clearEnd,
        schedule.days,
        input.medicalRecordId || null,
        id,
      ]
    );
    return result.rows[0] ? new Reminder(result.rows[0]) : null;
  }

  static async delete(id: string): Promise<void> {
    await pool.query('DELETE FROM reminders WHERE id = $1', [id]);
  }
}
