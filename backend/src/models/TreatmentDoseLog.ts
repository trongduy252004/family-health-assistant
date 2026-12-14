import { pool } from '../config/db';
import { DateString, DbRow, toDateString } from './base';
import { TreatmentMedication } from './TreatmentMedication';
import { TreatmentRoadmap } from './TreatmentRoadmap';

export type DoseStatus = 'taken' | 'skipped' | 'missed' | string;

export type DoseLogInput = {
  roadmapId: string;
  medicationId?: string | null;
  logDate: DateString;
  timeSlot: string;
  status?: DoseStatus;
};

/** Một lần điểm danh uống thuốc theo lộ trình (bảng treatment_dose_logs). */
export class TreatmentDoseLog {
  protected id: string; // id UUID (khoá chính, tự sinh)
  protected roadmap: TreatmentRoadmap | null; // roadmap_id → treatment_roadmaps.id
  protected medication: TreatmentMedication | null; // medication_id → treatment_medications.id
  protected logDate: DateString;
  protected timeSlot: string;
  protected status: DoseStatus;
  protected loggedAt: Date | null;

  constructor();
  constructor(
    roadmap: TreatmentRoadmap | null,
    medication: TreatmentMedication | null,
    logDate: DateString,
    timeSlot: string,
    status: DoseStatus,
    loggedAt: Date | null
  );
  constructor(
    roadmap: TreatmentRoadmap | null = null,
    medication: TreatmentMedication | null = null,
    logDate: DateString = '',
    timeSlot = '',
    status: DoseStatus = 'taken',
    loggedAt: Date | null = null
  ) {
    this.id = '';
    this.roadmap = roadmap;
    this.medication = medication;
    this.logDate = logDate;
    this.timeSlot = timeSlot;
    this.status = status;
    this.loggedAt = loggedAt;
  }

  /** Ánh xạ một dòng của bảng treatment_dose_logs thành đối tượng. */
  static fromRow(row: DbRow): TreatmentDoseLog {
    const log = new TreatmentDoseLog(
      row.roadmap_id ? TreatmentRoadmap.fromRow({ id: row.roadmap_id }) : null,
      row.medication_id ? TreatmentMedication.fromRow({ id: row.medication_id }) : null,
      toDateString(row.log_date)!,
      row.time_slot,
      row.status,
      row.logged_at ?? null
    );
    log.id = row.id;
    return log;
  }

  getId(): string {
    return this.id;
  }

  getRoadmap(): TreatmentRoadmap | null {
    return this.roadmap;
  }

  getMedication(): TreatmentMedication | null {
    return this.medication;
  }

  toJSON() {
    return {
      id: this.id,
      roadmapId: this.roadmap?.getId(),
      medicationId: this.medication?.getId() ?? null,
      logDate: this.logDate,
      timeSlot: this.timeSlot,
      status: this.status,
      loggedAt: this.loggedAt,
    };
  }

  /** Ghi (hoặc ghi đè) điểm danh của một khung giờ trong ngày. */
  static async record(input: DoseLogInput): Promise<TreatmentDoseLog> {
    const key = [input.roadmapId, input.medicationId || null, input.logDate, input.timeSlot];
    const existing = await pool.query(
      `SELECT id FROM treatment_dose_logs
       WHERE roadmap_id = $1 AND medication_id IS NOT DISTINCT FROM $2::uuid AND log_date = $3 AND time_slot = $4`,
      key
    );
    const result = existing.rows[0]
      ? await pool.query('UPDATE treatment_dose_logs SET status = $1, logged_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *', [
          input.status || 'taken',
          existing.rows[0].id,
        ])
      : await pool.query(
          `INSERT INTO treatment_dose_logs (roadmap_id, medication_id, log_date, time_slot, status) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
          [...key, input.status || 'taken']
        );
    return TreatmentDoseLog.fromRow(result.rows[0]);
  }

  /** 100 lần điểm danh gần nhất của một lộ trình. */
  static async findByRoadmap(roadmapId: string): Promise<TreatmentDoseLog[]> {
    const result = await pool.query(
      'SELECT * FROM treatment_dose_logs WHERE roadmap_id = $1 ORDER BY log_date DESC, logged_at DESC LIMIT 100',
      [roadmapId]
    );
    return result.rows.map((row) => TreatmentDoseLog.fromRow(row));
  }
}
