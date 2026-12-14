import { Db, DbRow } from './base';
import { TreatmentRoadmap } from './TreatmentRoadmap';

/** Giờ uống trong ngày, VD { morning: '08:00', evening: '18:00' }. */
export type DoseTiming = Partial<Record<'morning' | 'noon' | 'afternoon' | 'evening' | 'night', string>>;

export type TreatmentMedicationInput = {
  name: string;
  dosage?: string;
  timing?: DoseTiming;
  instructions?: string;
  advanceAlertMinutes?: number;
};

/** Thuốc trong một lộ trình điều trị (bảng treatment_medications). */
export class TreatmentMedication {
  protected id: string; // id UUID (khoá chính, tự sinh)
  protected roadmap: TreatmentRoadmap | null; // roadmap_id → treatment_roadmaps.id
  protected name: string;
  protected dosage: string;
  protected timing: DoseTiming; // cột JSONB
  protected instructions: string;
  protected advanceAlertMinutes: number;
  protected createdAt: Date | null;

  constructor();
  constructor(
    roadmap: TreatmentRoadmap | null,
    name: string,
    dosage: string,
    timing: DoseTiming,
    instructions: string,
    advanceAlertMinutes: number,
    createdAt: Date | null
  );
  constructor(
    roadmap: TreatmentRoadmap | null = null,
    name = '',
    dosage = '',
    timing: DoseTiming = {},
    instructions = 'after_meal',
    advanceAlertMinutes = 15,
    createdAt: Date | null = null
  ) {
    this.id = '';
    this.roadmap = roadmap;
    this.name = name;
    this.dosage = dosage;
    this.timing = timing;
    this.instructions = instructions;
    this.advanceAlertMinutes = advanceAlertMinutes;
    this.createdAt = createdAt;
  }

  /** Ánh xạ một dòng của bảng treatment_medications thành đối tượng. */
  static fromRow(row: DbRow): TreatmentMedication {
    const medication = new TreatmentMedication(
      row.roadmap_id ? TreatmentRoadmap.fromRow({ id: row.roadmap_id }) : null,
      row.name,
      row.dosage,
      row.timing || {},
      row.instructions,
      Number(row.advance_alert_minutes ?? 15),
      row.created_at ?? null
    );
    medication.id = row.id;
    return medication;
  }

  getId(): string {
    return this.id;
  }

  getRoadmap(): TreatmentRoadmap | null {
    return this.roadmap;
  }

  toJSON() {
    return {
      id: this.id,
      roadmapId: this.roadmap?.getId(),
      name: this.name,
      dosage: this.dosage,
      timing: this.timing,
      instructions: this.instructions,
      advanceAlertMinutes: this.advanceAlertMinutes,
      createdAt: this.createdAt,
    };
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
    return TreatmentMedication.fromRow(result.rows[0]);
  }
}
