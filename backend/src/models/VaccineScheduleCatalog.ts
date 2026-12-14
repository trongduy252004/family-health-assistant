import { pool } from '../config/db';
import { DbRow } from './base';
import { VaccineDiseaseInfo } from './VaccineDiseaseInfo';

/**
 * Một mốc tiêm trong lịch tiêm chủng chuẩn, Thông tư 52/2025/TT-BYT và vắc-xin dịch vụ (bảng vaccine_schedule_catalog).
 * Quan hệ n - n với VaccineDiseaseInfo qua bảng nối vaccine_schedule_catalog_diseases.
 */
export class VaccineScheduleCatalog {
  protected id: string; // id UUID (khoá chính, tự sinh)
  protected templateKey: string | null;
  protected planKey: string | null;
  protected diseaseName: string;
  protected diseaseKeys: string[]; // cột disease_keys TEXT[]
  protected vaccineLabel: string | null;
  protected doseOrder: number;
  protected doseCount: number | null;
  protected doseName: string | null;
  protected targetAgeMonths: number;
  protected targetAgeDays: number;
  protected targetAgeGroup: string | null;
  protected route: string | null;
  protected advanceAlertDays: number | null;
  protected recurrenceMonths: number | null;
  protected isActive: boolean;
  protected isDeprecated: boolean;
  protected createdAt: Date | null;
  protected updatedAt: Date | null;
  protected diseaseInfo: VaccineDiseaseInfo[]; // n - n qua vaccine_schedule_catalog_diseases

  constructor();
  constructor(
    templateKey: string | null,
    planKey: string | null,
    diseaseName: string,
    diseaseKeys: string[],
    vaccineLabel: string | null,
    doseOrder: number,
    doseCount: number | null,
    doseName: string | null,
    targetAgeMonths: number,
    targetAgeDays: number,
    targetAgeGroup: string | null,
    route: string | null,
    advanceAlertDays: number | null,
    recurrenceMonths: number | null,
    isActive: boolean,
    isDeprecated: boolean,
    createdAt: Date | null,
    updatedAt: Date | null,
    diseaseInfo: VaccineDiseaseInfo[]
  );
  constructor(
    templateKey: string | null = null,
    planKey: string | null = null,
    diseaseName = '',
    diseaseKeys: string[] = [],
    vaccineLabel: string | null = null,
    doseOrder = 1,
    doseCount: number | null = null,
    doseName: string | null = null,
    targetAgeMonths = 0,
    targetAgeDays = 0,
    targetAgeGroup: string | null = null,
    route: string | null = null,
    advanceAlertDays: number | null = null,
    recurrenceMonths: number | null = null,
    isActive = true,
    isDeprecated = false,
    createdAt: Date | null = null,
    updatedAt: Date | null = null,
    diseaseInfo: VaccineDiseaseInfo[] = []
  ) {
    this.id = '';
    this.templateKey = templateKey;
    this.planKey = planKey;
    this.diseaseName = diseaseName;
    this.diseaseKeys = diseaseKeys;
    this.vaccineLabel = vaccineLabel;
    this.doseOrder = doseOrder;
    this.doseCount = doseCount;
    this.doseName = doseName;
    this.targetAgeMonths = targetAgeMonths;
    this.targetAgeDays = targetAgeDays;
    this.targetAgeGroup = targetAgeGroup;
    this.route = route;
    this.advanceAlertDays = advanceAlertDays;
    this.recurrenceMonths = recurrenceMonths;
    this.isActive = isActive;
    this.isDeprecated = isDeprecated;
    this.createdAt = createdAt;
    this.updatedAt = updatedAt;
    this.diseaseInfo = diseaseInfo;
  }

  /** Ánh xạ một dòng của bảng vaccine_schedule_catalog (kèm thông tin bệnh gom từ bảng nối) thành đối tượng. */
  static fromRow(row: DbRow): VaccineScheduleCatalog {
    const template = new VaccineScheduleCatalog(
      row.template_key ?? null,
      row.plan_key ?? null,
      row.disease_name,
      row.disease_keys || [],
      row.vaccine_label ?? null,
      Number(row.dose_order || 1),
      row.dose_count ?? null,
      row.dose_name ?? null,
      Number(row.target_age_months || 0),
      Number(row.target_age_days || 0),
      row.target_age_group ?? null,
      row.route ?? null,
      row.advance_alert_days ?? null,
      row.recurrence_months ?? null,
      row.is_active !== false,
      Boolean(row.is_deprecated),
      row.created_at ?? null,
      row.updated_at ?? null,
      (row.disease_info || []).map((d: DbRow) => VaccineDiseaseInfo.fromRow(d))
    );
    template.id = row.id;
    return template;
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

  toJSON() {
    return {
      id: this.id,
      templateKey: this.templateKey,
      planKey: this.planKey,
      diseaseName: this.diseaseName,
      diseaseKeys: this.diseaseKeys,
      vaccineLabel: this.vaccineLabel,
      doseOrder: this.doseOrder,
      doseCount: this.doseCount,
      doseName: this.doseName,
      targetAgeMonths: this.targetAgeMonths,
      targetAgeDays: this.targetAgeDays,
      targetAgeGroup: this.targetAgeGroup,
      route: this.route,
      advanceAlertDays: this.advanceAlertDays,
      recurrenceMonths: this.recurrenceMonths,
      isActive: this.isActive,
      isDeprecated: this.isDeprecated,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      diseaseInfo: this.diseaseInfo,
    };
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
    VaccineScheduleCatalog.cache = result.rows.map((row) => VaccineScheduleCatalog.fromRow(row));
    return VaccineScheduleCatalog.cache;
  }

  /** Các mốc đang áp dụng, dùng để sinh lịch tiêm cho một người. */
  static async findActive(): Promise<VaccineScheduleCatalog[]> {
    return (await VaccineScheduleCatalog.findAll()).filter((t) => t.isActive);
  }
}
