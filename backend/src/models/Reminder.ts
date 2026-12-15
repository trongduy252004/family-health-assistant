import { pool } from '../config/db';
import { DateString, DbRow, toDateString } from './base';
import { ReminderLog } from './ReminderLog';
import { FamilyMember } from './FamilyMember';
import { MedicalRecord } from './MedicalRecord';
import { User } from './User';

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

export type ReminderDetail = ReturnType<typeof Reminder.toDetailJSON>;

/** Lịch nhắc: uống thuốc, tái khám, tiêm chủng, đo chỉ số... (bảng reminders). */
export class Reminder {
  protected id: string; // id UUID (khoá chính, tự sinh)
  protected familyMember: FamilyMember | null; // family_member_id → family_members.id
  protected creator: User | null; // created_by → users.id
  protected medicalRecord: MedicalRecord | null; // medical_record_id → medical_records.id (có thể trống)
  protected reminderType: ReminderType;
  protected title: string;
  protected notes: string | null;
  protected frequencyType: FrequencyType;
  protected reminderTimes: string[]; // cột reminder_times TIME[]
  protected customDays: number[] | null; // cột custom_days INTEGER[]
  protected startDate: DateString | null;
  protected endDate: DateString | null;
  protected isActive: boolean;
  protected createdAt: Date | null;

  constructor();
  constructor(
    familyMember: FamilyMember | null,
    creator: User | null,
    medicalRecord: MedicalRecord | null,
    reminderType: ReminderType,
    title: string,
    notes: string | null,
    frequencyType: FrequencyType,
    reminderTimes: string[],
    customDays: number[] | null,
    startDate: DateString | null,
    endDate: DateString | null,
    isActive: boolean,
    createdAt: Date | null
  );
  constructor(
    familyMember: FamilyMember | null = null,
    creator: User | null = null,
    medicalRecord: MedicalRecord | null = null,
    reminderType: ReminderType = 'other',
    title = '',
    notes: string | null = null,
    frequencyType: FrequencyType = 'none',
    reminderTimes: string[] = [],
    customDays: number[] | null = null,
    startDate: DateString | null = null,
    endDate: DateString | null = null,
    isActive = true,
    createdAt: Date | null = null
  ) {
    this.id = '';
    this.familyMember = familyMember;
    this.creator = creator;
    this.medicalRecord = medicalRecord;
    this.reminderType = reminderType;
    this.title = title;
    this.notes = notes;
    this.frequencyType = frequencyType;
    this.reminderTimes = reminderTimes;
    this.customDays = customDays;
    this.startDate = startDate;
    this.endDate = endDate;
    this.isActive = isActive;
    this.createdAt = createdAt;
  }

  /** Ánh xạ một dòng của bảng reminders (kèm tên người tạo nếu có) thành đối tượng. */
  static fromRow(row: DbRow): Reminder {
    const reminder = new Reminder(
      row.family_member_id ? FamilyMember.fromRow({ id: row.family_member_id }) : null,
      row.created_by ? User.fromRow({ id: row.created_by, full_name: row.creator_name ?? null }) : null,
      row.medical_record_id ? MedicalRecord.fromRow({ id: row.medical_record_id }) : null,
      row.reminder_type,
      row.title,
      row.notes ?? null,
      row.frequency_type,
      row.reminder_times || [],
      row.custom_days ?? null,
      toDateString(row.start_date),
      toDateString(row.end_date),
      row.is_active !== false,
      row.created_at ?? null
    );
    reminder.id = row.id;
    return reminder;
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

  getCreator(): User | null {
    return this.creator;
  }

  getMedicalRecord(): MedicalRecord | null {
    return this.medicalRecord;
  }

  toJSON() {
    return {
      id: this.id,
      familyMemberId: this.familyMember?.getId(),
      createdBy: this.creator?.getId() ?? null,
      medicalRecordId: this.medicalRecord?.getId() ?? null,
      reminderType: this.reminderType,
      title: this.title,
      notes: this.notes,
      frequencyType: this.frequencyType,
      reminderTimes: this.reminderTimes,
      customDays: this.customDays,
      startDate: this.startDate,
      endDate: this.endDate,
      isActive: this.isActive,
      createdAt: this.createdAt,
      creatorName: this.creator?.getFullName() ?? null,
    };
  }

  /** Dữ liệu trả về cho ứng dụng: lịch nhắc kèm nhật ký xác nhận (row.recent_logs do câu truy vấn gom từ bảng reminder_logs). */
  static toDetailJSON(row: DbRow) {
    return {
      ...Reminder.fromRow(row).toJSON(),
      recentLogs: ((row.recent_logs || []) as DbRow[]).map((log) => ReminderLog.fromRow(log).toJSON()),
    };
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
    return result.rows[0] ? Reminder.fromRow(result.rows[0]) : null;
  }

  /** Lịch nhắc đang bật của một thành viên, kèm nhật ký xác nhận. */
  static async findByMember(familyMemberId: string): Promise<ReminderDetail[]> {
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
    return result.rows.map((row) => Reminder.toDetailJSON(row));
  }

  static async create(input: ReminderInput, createdBy: string, schedule: { start: DateString | null; end: DateString | null; days: number[] | null }): Promise<ReminderDetail> {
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
    return Reminder.toDetailJSON(result.rows[0]);
  }

  /**
   * Cập nhật các trường được gửi lên. Đổi tần suất sẽ đặt lại ngày trong tuần;
   * gửi endDate = null (khác 'none') để bỏ ngày kết thúc.
   */
  static async update(
    id: string,
    input: Partial<ReminderInput>,
    schedule: { start: DateString | null; end: DateString | null; days: number[] | null }
  ): Promise<ReminderDetail | null> {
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
    return result.rows[0] ? Reminder.toDetailJSON(result.rows[0]) : null;
  }

  static async delete(id: string): Promise<void> {
    await pool.query('DELETE FROM reminders WHERE id = $1', [id]);
  }
}
