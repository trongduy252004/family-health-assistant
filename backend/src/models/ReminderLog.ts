import { pool } from '../config/db';
import { DbRow } from './base';
import type { Reminder } from './Reminder';

export type ReminderLogStatus = 'completed' | 'skipped';

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const RETENTION_DAYS = 90;

/** Một lần xác nhận đã làm / bỏ qua của một mốc nhắc. */
export class ReminderLog {
  private id: string;
  private reminderId: string;
  private reminder: Reminder | null;
  private scheduledTime: Date;
  private status: ReminderLogStatus;
  private actionTime: Date | null;

  constructor(row: DbRow) {
    this.id = row.id;
    this.reminderId = row.reminder_id;
    this.reminder = row.reminder ?? null;
    this.scheduledTime = row.scheduled_time;
    this.status = row.status;
    this.actionTime = row.action_time ?? null;
  }

  getReminder(): Reminder | null {
    return this.reminder;
  }

  setReminder(reminder: Reminder | null): void {
    this.reminder = reminder;
  }

  toJSON() {
    const { reminder, ...data } = this;
    return data;
  }

  /**
   * Đổi mốc giờ app gửi lên thành thời điểm tuyệt đối. Chuỗi không có múi giờ là giờ Việt Nam (UTC+7);
   * chuỗi chỉ có giờ ("08:00") được hiểu là hôm nay.
   */
  static parseScheduledTime(value: unknown): Date | null {
    const text = typeof value === 'string' ? value.trim() : '';
    if (!text) return null;
    let date: Date;
    if (text.includes('T') || /^\d{4}-\d{2}-\d{2}/.test(text)) {
      date = new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(text) ? text : `${text}+07:00`);
    } else {
      const vnToday = new Date(Date.now() + VN_OFFSET_MS).toISOString().slice(0, 10);
      date = new Date(`${vnToday}T${text.substring(0, 8).padEnd(8, ':00')}+07:00`);
    }
    return isNaN(date.getTime()) ? null : date;
  }

  /** Mốc nhắc thuộc một ngày sau hôm nay (theo giờ Việt Nam). */
  static isFutureDay(time: Date): boolean {
    const day = (ms: number) => new Date(ms + VN_OFFSET_MS).toISOString().slice(0, 10);
    return day(time.getTime()) > day(Date.now());
  }

  /** Ghi (hoặc ghi đè) kết quả của một mốc nhắc; nhật ký quá 90 ngày được dọn đi. */
  static async record(reminderId: string, scheduledTime: Date, status: ReminderLogStatus): Promise<ReminderLog> {
    const result = await pool.query(
      `INSERT INTO reminder_logs (reminder_id, scheduled_time, status, action_time)
       VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
       ON CONFLICT (reminder_id, scheduled_time) DO UPDATE SET status = EXCLUDED.status, action_time = CURRENT_TIMESTAMP
       RETURNING *`,
      [reminderId, scheduledTime, status]
    );
    await pool.query(
      `DELETE FROM reminder_logs WHERE reminder_id = $1 AND scheduled_time < CURRENT_TIMESTAMP - ($2 || ' days')::interval`,
      [reminderId, RETENTION_DAYS]
    );
    return new ReminderLog(result.rows[0]);
  }

  /** Hoàn tác xác nhận của một mốc nhắc. */
  static async remove(reminderId: string, scheduledTime: Date): Promise<void> {
    await pool.query('DELETE FROM reminder_logs WHERE reminder_id = $1 AND scheduled_time = $2', [reminderId, scheduledTime]);
  }
}
