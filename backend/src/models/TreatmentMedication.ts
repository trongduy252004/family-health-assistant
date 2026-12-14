import { Db, DbRow } from './base';
import type { TreatmentDoseLog } from './TreatmentDoseLog';
import type { TreatmentRoadmap } from './TreatmentRoadmap';

/** Giờ uống trong ngày, VD { morning: '08:00', evening: '18:00' }. */
export type DoseTiming = Partial<Record<'morning' | 'noon' | 'afternoon' | 'evening' | 'night', string>>;

export type TreatmentMedicationInput = {
  name: string;
  dosage?: string;
  timing?: DoseTiming;
  instructions?: string;
  advanceAlertMinutes?: number;
};

/** Thuốc trong một lộ trình điều trị. */
export class TreatmentMedication {
  private id: string;
  private roadmapId: string;
  private roadmap: TreatmentRoadmap | null;
  private name: string;
  private dosage: string;
  private timing: DoseTiming;
  private instructions: string;
  private advanceAlertMinutes: number;
  private doseLogs: TreatmentDoseLog[];
  private createdAt: Date | null;

  constructor(row: DbRow) {
    this.id = row.id;
    this.roadmapId = row.roadmap_id;
    this.roadmap = row.roadmap ?? null;
    this.name = row.name;
    this.dosage = row.dosage;
    this.timing = row.timing || {};
    this.instructions = row.instructions;
    this.advanceAlertMinutes = Number(row.advance_alert_minutes ?? 15);
    this.doseLogs = row.dose_logs ?? [];
    this.createdAt = row.created_at ?? null;
  }

  getRoadmap(): TreatmentRoadmap | null {
    return this.roadmap;
  }

  setRoadmap(roadmap: TreatmentRoadmap | null): void {
    this.roadmap = roadmap;
  }

  getDoseLogs(): TreatmentDoseLog[] {
    return this.doseLogs;
  }

  setDoseLogs(logs: TreatmentDoseLog[]): void {
    this.doseLogs = logs;
  }

  toJSON() {
    const { roadmap, doseLogs, ...data } = this;
    return data;
  }

  static async create(db: Db, roadmapId: string, input: TreatmentMedicationInput): Promise<TreatmentMedication> {
    const timing = input.timing && typeof input.timing === 'object' ? input.timing : { morning: '08:00', evening: '18:00' };
    const result = await db.query(
      `INSERT INTO treatment_medications (roadmap_id, name, dosage, timing, instructions, advance_alert_minutes)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [
        roadmapId,
        input.name.trim(),
        String(input.dosage || '').trim() || '1 viên',
        JSON.stringify(timing),
        input.instructions || 'after_meal',
        Number(input.advanceAlertMinutes) || 15,
      ]
    );
    return new TreatmentMedication(result.rows[0]);
  }
}
