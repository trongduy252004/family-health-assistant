import { pool } from '../config/db';
import { DbRow } from './base';
import { VaccineDiseaseInfo } from './VaccineDiseaseInfo';
import type { VaccineSchedule } from './VaccineSchedule';

/** Một mốc tiêm trong lịch tiêm chủng chuẩn (Thông tư 52/2025/TT-BYT và vắc-xin dịch vụ). */
export class VaccineScheduleCatalog {
  private id: string;
  private templateKey: string | null;
  private planKey: string | null;
  private diseaseName: string;
  private diseaseKeys: string[];
  private vaccineLabel: string | null;
  private doseOrder: number;
  private doseCount: number | null;
  private doseName: string | null;
  private targetAgeMonths: number;
  private targetAgeDays: number;
  private targetAgeGroup: string | null;
  private route: string | null;
  private advanceAlertDays: number | null;
  private recurrenceMonths: number | null;
  private isActive: boolean;
  private isDeprecated: boolean;
  private createdAt: Date | null;
  private updatedAt: Date | null;
  private diseaseInfo: VaccineDiseaseInfo[];
  private vaccineSchedules: VaccineSchedule[];

  constructor(row: DbRow) {
    this.id = row.id;
    this.templateKey = row.template_key ?? null;
    this.planKey = row.plan_key ?? null;
    this.diseaseName = row.disease_name;
    this.diseaseKeys = row.disease_keys || [];
    this.vaccineLabel = row.vaccine_label ?? null;
    this.doseOrder = Number(row.dose_order || 1);
    this.doseCount = row.dose_count ?? null;
    this.doseName = row.dose_name ?? null;
    this.targetAgeMonths = Number(row.target_age_months || 0);
    this.targetAgeDays = Number(row.target_age_days || 0);
    this.targetAgeGroup = row.target_age_group ?? null;
    this.route = row.route ?? null;
    this.advanceAlertDays = row.advance_alert_days ?? null;
    this.recurrenceMonths = row.recurrence_months ?? null;
    this.isActive = row.is_active !== false;
    this.isDeprecated = Boolean(row.is_deprecated);
    this.createdAt = row.created_at ?? null;
    this.updatedAt = row.updated_at ?? null;
    this.diseaseInfo = (row.disease_info || []).map((d: DbRow) => new VaccineDiseaseInfo(d));
    this.vaccineSchedules = row.vaccine_schedules ?? [];
  }

  getId(): string {
    return this.id;
  }
  getDiseaseName(): string {
    return this.diseaseName;
  }
  getDoseOrder(): number {
    return this.doseOrder;
  }
  getDoseName(): string | null {
    return this.doseName;
  }
  getTargetAgeMonths(): number {
    return this.targetAgeMonths;
  }
  getTargetAgeDays(): number {
    return this.targetAgeDays;
  }
  getTargetAgeGroup(): string | null {
    return this.targetAgeGroup;
  }
  getAdvanceAlertDays(): number | null {
    return this.advanceAlertDays;
  }
  getRecurrenceMonths(): number | null {
    return this.recurrenceMonths;
  }

  getDiseaseInfo(): VaccineDiseaseInfo[] {
    return this.diseaseInfo;
  }

  getVaccineSchedules(): VaccineSchedule[] {
    return this.vaccineSchedules;
  }

  setVaccineSchedules(schedules: VaccineSchedule[]): void {
    this.vaccineSchedules = schedules;
  }

  toJSON() {
    const { vaccineSchedules, ...data } = this;
    return data;
  }

  private static cache: VaccineScheduleCatalog[] | null = null;

  /** Toàn bộ mốc tiêm còn dùng, kèm thông tin bệnh (dữ liệu tĩnh, lưu đệm trong bộ nhớ). */
  static async findAll(): Promise<VaccineScheduleCatalog[]> {
    if (VaccineScheduleCatalog.cache) return VaccineScheduleCatalog.cache;
    const result = await pool.query(
      `SELECT c.*,
         COALESCE((SELECT json_agg(i.* ORDER BY i.disease_key)
                   FROM vaccine_schedule_catalog_diseases cd JOIN vaccine_disease_info i ON i.disease_key = cd.disease_key
                   WHERE cd.template_id = c.id), '[]'::json) AS disease_info
       FROM vaccine_schedule_catalog c
       WHERE c.is_deprecated = FALSE
       ORDER BY c.target_age_months, c.target_age_days, c.disease_name, c.dose_order`
    );
    VaccineScheduleCatalog.cache = result.rows.map((row) => new VaccineScheduleCatalog(row));
    return VaccineScheduleCatalog.cache;
  }

  /** Các mốc đang áp dụng, dùng để sinh lịch tiêm cho một người. */
  static async findActive(): Promise<VaccineScheduleCatalog[]> {
    return (await VaccineScheduleCatalog.findAll()).filter((t) => t.isActive);
  }
}
