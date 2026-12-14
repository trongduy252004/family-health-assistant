import { pool } from '../config/db';
import { DateString, DbRow, toDateString } from './base';
import type { TreatmentMedication } from './TreatmentMedication';
import type { TreatmentRoadmap } from './TreatmentRoadmap';

export type DoseStatus = 'taken' | 'skipped' | 'missed' | string;

export type DoseLogInput = {
  roadmapId: string;
  medicationId?: string | null;
  logDate: DateString;
  timeSlot: string;
  status?: DoseStatus;
};

/** Một lần điểm danh uống thuốc theo lộ trình. */
export class TreatmentDoseLog {
  private id: string;
  private roadmapId: string;
  private roadmap: TreatmentRoadmap | null;
  private medicationId: string | null;
  private medication: TreatmentMedication | null;
  private logDate: DateString;
  private timeSlot: string;
  private status: DoseStatus;
  private loggedAt: Date | null;

  constructor(row: DbRow) {
    this.id = row.id;
    this.roadmapId = row.roadmap_id;
    this.roadmap = row.roadmap ?? null;
    this.medicationId = row.medication_id ?? null;
    this.medication = row.medication ?? null;
    this.logDate = toDateString(row.log_date)!;
    this.timeSlot = row.time_slot;
    this.status = row.status;
    this.loggedAt = row.logged_at ?? null;
  }

  getRoadmap(): TreatmentRoadmap | null {
    return this.roadmap;
  }

  setRoadmap(roadmap: TreatmentRoadmap | null): void {
    this.roadmap = roadmap;
  }

  getMedication(): TreatmentMedication | null {
    return this.medication;
  }

  setMedication(medication: TreatmentMedication | null): void {
    this.medication = medication;
  }

  toJSON() {
    const { roadmap, medication, ...data } = this;
    return data;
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
    return new TreatmentDoseLog(result.rows[0]);
  }

  /** 100 lần điểm danh gần nhất của một lộ trình. */
  static async findByRoadmap(roadmapId: string): Promise<TreatmentDoseLog[]> {
    const result = await pool.query(
      'SELECT * FROM treatment_dose_logs WHERE roadmap_id = $1 ORDER BY log_date DESC, logged_at DESC LIMIT 100',
      [roadmapId]
    );
    return result.rows.map((row) => new TreatmentDoseLog(row));
  }
}
