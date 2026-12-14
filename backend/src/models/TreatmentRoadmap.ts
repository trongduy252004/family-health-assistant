import { pool } from '../config/db';
import { formatVNDate } from '../utils/vnDate';
import { DateString, DbRow, toDateString, withTransaction } from './base';
import { TreatmentMedication, TreatmentMedicationInput } from './TreatmentMedication';
import type { FamilyMember } from './FamilyMember';
import type { TreatmentDoseLog } from './TreatmentDoseLog';
import type { User } from './User';

export type RoadmapStatus = 'active' | 'paused' | 'completed' | string;
export type CyclePhase = 'on' | 'off' | 'regular' | 'completed' | 'not_started';

/** Trạng thái hôm nay trong lộ trình (đợt uống / đợt nghỉ nếu điều trị ngắt quãng). */
export type CycleStatus = {
  hasCycle: boolean;
  isTodayActiveDosing: boolean;
  currentDayInCycle: number;
  totalCycleDays: number;
  phase: CyclePhase;
  message: string;
};

export type TreatmentRoadmapInput = {
  familyMemberId: string;
  title: string;
  diagnosis?: string | null;
  startDate: DateString;
  endDate: DateString;
  cycleDaysOn?: number;
  cycleDaysOff?: number;
  status?: RoadmapStatus;
  notes?: string | null;
  medications?: TreatmentMedicationInput[];
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Lộ trình điều trị dài ngày (có thể uống theo chu kỳ uống / nghỉ). */
export class TreatmentRoadmap {
  private id: string;
  private familyMemberId: string;
  private familyMember: FamilyMember | null;
  private createdBy: string | null;
  private creator: User | null;
  private title: string;
  private diagnosis: string | null;
  private startDate: DateString;
  private endDate: DateString;
  private cycleDaysOn: number;
  private cycleDaysOff: number;
  private status: RoadmapStatus;
  private notes: string | null;
  private createdAt: Date | null;
  private updatedAt: Date | null;
  private creatorName: string | null;
  private medications: TreatmentMedication[];
  private doseLogs: TreatmentDoseLog[];
  private cycleStatus: CycleStatus;
  private progressPercent: number;

  constructor(row: DbRow, medications: TreatmentMedication[] = []) {
    this.id = row.id;
    this.familyMemberId = row.family_member_id;
    this.familyMember = row.family_member ?? null;
    this.createdBy = row.created_by ?? null;
    this.creator = row.creator ?? null;
    this.title = row.title;
    this.diagnosis = row.diagnosis ?? null;
    this.startDate = toDateString(row.start_date)!;
    this.endDate = toDateString(row.end_date)!;
    this.cycleDaysOn = Number(row.cycle_days_on || 0);
    this.cycleDaysOff = Number(row.cycle_days_off || 0);
    this.status = row.status;
    this.notes = row.notes ?? null;
    this.createdAt = row.created_at ?? null;
    this.updatedAt = row.updated_at ?? null;
    this.creatorName = row.creator_name ?? null;
    this.medications = medications;
    this.doseLogs = row.dose_logs ?? [];
    this.cycleStatus = this.computeCycleStatus(new Date());
    this.progressPercent = this.computeProgress(new Date());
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

  getMedications(): TreatmentMedication[] {
    return this.medications;
  }

  getDoseLogs(): TreatmentDoseLog[] {
    return this.doseLogs;
  }

  setDoseLogs(logs: TreatmentDoseLog[]): void {
    this.doseLogs = logs;
  }

  toJSON() {
    const { familyMember, creator, doseLogs, ...data } = this;
    return data;
  }

  private daysSinceStart(now: Date): number {
    return Math.floor((now.getTime() - new Date(this.startDate).getTime()) / DAY_MS);
  }

  computeCycleStatus(now: Date): CycleStatus {
    const start = new Date(this.startDate);
    const end = new Date(this.endDate);
    const hasCycle = this.cycleDaysOn > 0 && this.cycleDaysOff > 0;
    const totalCycleDays = this.cycleDaysOn + this.cycleDaysOff;
    const status: CycleStatus = {
      hasCycle,
      isTodayActiveDosing: true,
      currentDayInCycle: 1,
      totalCycleDays,
      phase: 'regular',
      message: 'Uống thuốc hàng ngày theo đơn',
    };

    if (now < start) {
      return { ...status, phase: 'not_started', isTodayActiveDosing: false, message: `Lộ trình sẽ bắt đầu vào ngày ${formatVNDate(start)}` };
    }
    // end_date là 00:00 của ngày kết thúc: vẫn đang điều trị cho tới hết ngày đó
    if (now.getTime() >= end.getTime() + DAY_MS) {
      return { ...status, phase: 'completed', isTodayActiveDosing: false, message: 'Lộ trình điều trị đã hoàn tất' };
    }
    if (!hasCycle) return status;

    const dayIndex = ((this.daysSinceStart(now) % totalCycleDays) + totalCycleDays) % totalCycleDays;
    if (dayIndex < this.cycleDaysOn) {
      return {
        ...status,
        currentDayInCycle: dayIndex + 1,
        phase: 'on',
        message: `Ngày ${dayIndex + 1}/${this.cycleDaysOn} trong đợt uống (${this.cycleDaysOff} ngày nghỉ tiếp theo)`,
      };
    }
    return {
      ...status,
      currentDayInCycle: dayIndex + 1,
      phase: 'off',
      isTodayActiveDosing: false,
      message: `Hôm nay là ngày NGHỈ ${dayIndex - this.cycleDaysOn + 1}/${this.cycleDaysOff} theo chu kỳ điều trị`,
    };
  }

  /** Phần trăm số ngày đã qua của lộ trình. */
  computeProgress(now: Date): number {
    const totalDays = Math.max(1, Math.floor((new Date(this.endDate).getTime() - new Date(this.startDate).getTime()) / DAY_MS) + 1);
    const daysPassed = Math.max(0, Math.min(totalDays, this.daysSinceStart(now) + 1));
    return Math.min(100, Math.round((daysPassed / totalDays) * 100));
  }

  // ---------------------------------------------------------------------------
  // Truy vấn và ghi dữ liệu
  // ---------------------------------------------------------------------------

  static async findById(id: string): Promise<TreatmentRoadmap | null> {
    const result = await pool.query('SELECT * FROM treatment_roadmaps WHERE id = $1', [id]);
    return result.rows[0] ? new TreatmentRoadmap(result.rows[0]) : null;
  }

  /** Lộ trình của một thành viên kèm thuốc (mới nhất trước). */
  static async findByMember(familyMemberId: string): Promise<TreatmentRoadmap[]> {
    const result = await pool.query(
      `SELECT tr.*, u.full_name AS creator_name,
         COALESCE((SELECT json_agg(tm.* ORDER BY tm.created_at) FROM treatment_medications tm WHERE tm.roadmap_id = tr.id), '[]'::json) AS medications
       FROM treatment_roadmaps tr
       LEFT JOIN users u ON u.id = tr.created_by
       WHERE tr.family_member_id = $1
       ORDER BY tr.start_date DESC, tr.created_at DESC`,
      [familyMemberId]
    );
    return result.rows.map((row) => new TreatmentRoadmap(row, row.medications.map((m: DbRow) => new TreatmentMedication(m))));
  }

  /** Tạo cùng một lộ trình (kèm thuốc) cho từng thành viên trong danh sách. */
  static async createForMembers(memberIds: string[], input: TreatmentRoadmapInput, createdBy: string): Promise<TreatmentRoadmap[]> {
    const medications = (input.medications || []).filter((m) => m?.name);
    return withTransaction(async (client) => {
      const created: TreatmentRoadmap[] = [];
      for (const memberId of memberIds) {
        const result = await client.query(
          `INSERT INTO treatment_roadmaps (family_member_id, created_by, title, diagnosis, start_date, end_date, cycle_days_on, cycle_days_off, status, notes)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active', $9) RETURNING *`,
          [
            memberId,
            createdBy,
            input.title.trim(),
            input.diagnosis?.trim() || null,
            input.startDate,
            input.endDate,
            Number(input.cycleDaysOn) || 0,
            Number(input.cycleDaysOff) || 0,
            input.notes?.trim() || null,
          ]
        );
        const meds: TreatmentMedication[] = [];
        for (const med of medications) meds.push(await TreatmentMedication.create(client, result.rows[0].id, med));
        created.push(new TreatmentRoadmap(result.rows[0], meds));
      }
      return created;
    });
  }

  static async update(id: string, input: Partial<TreatmentRoadmapInput>): Promise<TreatmentRoadmap | null> {
    const optionalInt = (value: unknown) => (value === undefined || value === null || value === '' ? null : Number(value));
    const result = await pool.query(
      `UPDATE treatment_roadmaps SET
         title = COALESCE($1, title), diagnosis = COALESCE($2, diagnosis),
         start_date = COALESCE($3, start_date), end_date = COALESCE($4, end_date),
         cycle_days_on = COALESCE($5, cycle_days_on), cycle_days_off = COALESCE($6, cycle_days_off),
         status = COALESCE($7, status), notes = COALESCE($8, notes), updated_at = CURRENT_TIMESTAMP
       WHERE id = $9 RETURNING *`,
      [
        input.title || null,
        input.diagnosis || null,
        input.startDate || null,
        input.endDate || null,
        optionalInt(input.cycleDaysOn),
        optionalInt(input.cycleDaysOff),
        input.status || null,
        input.notes || null,
        id,
      ]
    );
    return result.rows[0] ? new TreatmentRoadmap(result.rows[0]) : null;
  }

  static async delete(id: string): Promise<void> {
    await pool.query('DELETE FROM treatment_roadmaps WHERE id = $1', [id]);
  }
}
