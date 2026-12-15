import { pool } from '../config/db';
import { formatVNDate } from '../utils/vnDate';
import { DateString, DbRow, toDateString, withTransaction } from './base';
import { TreatmentMedication, TreatmentMedicationInput } from './TreatmentMedication';
import { FamilyMember } from './FamilyMember';
import { User } from './User';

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

export type TreatmentRoadmapDetail = ReturnType<typeof TreatmentRoadmap.toDetailJSON>;

/**
 * Lộ trình điều trị dài ngày, có thể uống theo chu kỳ uống / nghỉ (bảng treatment_roadmaps).
 * Trạng thái chu kỳ hôm nay và phần trăm tiến độ không lưu trong CSDL: được tính khi gửi cho ứng dụng.
 */
export class TreatmentRoadmap {
  protected id: string; // id UUID (khoá chính, tự sinh)
  protected familyMember: FamilyMember | null; // family_member_id → family_members.id
  protected creator: User | null; // created_by → users.id
  protected title: string;
  protected diagnosis: string | null;
  protected startDate: DateString;
  protected endDate: DateString;
  protected cycleDaysOn: number;
  protected cycleDaysOff: number;
  protected status: RoadmapStatus;
  protected notes: string | null;
  protected createdAt: Date | null;
  protected updatedAt: Date | null;

  constructor();
  constructor(
    familyMember: FamilyMember | null,
    creator: User | null,
    title: string,
    diagnosis: string | null,
    startDate: DateString,
    endDate: DateString,
    cycleDaysOn: number,
    cycleDaysOff: number,
    status: RoadmapStatus,
    notes: string | null,
    createdAt: Date | null,
    updatedAt: Date | null
  );
  constructor(
    familyMember: FamilyMember | null = null,
    creator: User | null = null,
    title = '',
    diagnosis: string | null = null,
    startDate: DateString = '',
    endDate: DateString = '',
    cycleDaysOn = 0,
    cycleDaysOff = 0,
    status: RoadmapStatus = 'active',
    notes: string | null = null,
    createdAt: Date | null = null,
    updatedAt: Date | null = null
  ) {
    this.id = '';
    this.familyMember = familyMember;
    this.creator = creator;
    this.title = title;
    this.diagnosis = diagnosis;
    this.startDate = startDate;
    this.endDate = endDate;
    this.cycleDaysOn = cycleDaysOn;
    this.cycleDaysOff = cycleDaysOff;
    this.status = status;
    this.notes = notes;
    this.createdAt = createdAt;
    this.updatedAt = updatedAt;
  }

  /** Ánh xạ một dòng của bảng treatment_roadmaps (kèm tên người tạo nếu có) thành đối tượng. */
  static fromRow(row: DbRow): TreatmentRoadmap {
    const roadmap = new TreatmentRoadmap(
      row.family_member_id ? FamilyMember.fromRow({ id: row.family_member_id }) : null,
      row.created_by ? User.fromRow({ id: row.created_by, full_name: row.creator_name ?? null }) : null,
      row.title,
      row.diagnosis ?? null,
      toDateString(row.start_date)!,
      toDateString(row.end_date)!,
      Number(row.cycle_days_on || 0),
      Number(row.cycle_days_off || 0),
      row.status,
      row.notes ?? null,
      row.created_at ?? null,
      row.updated_at ?? null
    );
    roadmap.id = row.id;
    return roadmap;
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

  toJSON() {
    const now = new Date();
    return {
      id: this.id,
      familyMemberId: this.familyMember?.getId(),
      createdBy: this.creator?.getId() ?? null,
      title: this.title,
      diagnosis: this.diagnosis,
      startDate: this.startDate,
      endDate: this.endDate,
      cycleDaysOn: this.cycleDaysOn,
      cycleDaysOff: this.cycleDaysOff,
      status: this.status,
      notes: this.notes,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      creatorName: this.creator?.getFullName() ?? null,
      cycleStatus: this.computeCycleStatus(now),
      progressPercent: this.computeProgress(now),
    };
  }

  /** Dữ liệu trả về cho ứng dụng: lộ trình kèm các thuốc của lộ trình (lấy từ bảng treatment_medications). */
  static toDetailJSON(row: DbRow, medications: TreatmentMedication[] = ((row.medications || []) as DbRow[]).map((m) => TreatmentMedication.fromRow(m))) {
    return {
      ...TreatmentRoadmap.fromRow(row).toJSON(),
      medications: medications.map((m) => m.toJSON()),
    };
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
    return result.rows[0] ? TreatmentRoadmap.fromRow(result.rows[0]) : null;
  }

  /** Lộ trình của một thành viên kèm thuốc (mới nhất trước). */
  static async findByMember(familyMemberId: string): Promise<TreatmentRoadmapDetail[]> {
    const result = await pool.query(
      `SELECT tr.*, u.full_name AS creator_name,
         COALESCE((SELECT json_agg(tm.* ORDER BY tm.created_at) FROM treatment_medications tm WHERE tm.roadmap_id = tr.id), '[]'::json) AS medications
       FROM treatment_roadmaps tr
       LEFT JOIN users u ON u.id = tr.created_by
       WHERE tr.family_member_id = $1
       ORDER BY tr.start_date DESC, tr.created_at DESC`,
      [familyMemberId]
    );
    return result.rows.map((row) => TreatmentRoadmap.toDetailJSON(row));
  }

  /** Tạo cùng một lộ trình (kèm thuốc) cho từng thành viên trong danh sách. */
  static async createForMembers(memberIds: string[], input: TreatmentRoadmapInput, createdBy: string): Promise<TreatmentRoadmapDetail[]> {
    const medications = (input.medications || []).filter((m) => m?.name);
    return withTransaction(async (client) => {
      const created: TreatmentRoadmapDetail[] = [];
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
        created.push(TreatmentRoadmap.toDetailJSON(result.rows[0], meds));
      }
      return created;
    });
  }

  static async update(id: string, input: Partial<TreatmentRoadmapInput>): Promise<TreatmentRoadmapDetail | null> {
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
    return result.rows[0] ? TreatmentRoadmap.toDetailJSON(result.rows[0]) : null;
  }

  static async delete(id: string): Promise<void> {
    await pool.query('DELETE FROM treatment_roadmaps WHERE id = $1', [id]);
  }
}
