import { pool } from '../config/db';
import { DbRow } from './base';
import { VaccineDiseaseInfo } from './VaccineDiseaseInfo';

export type VaccineScheduleCatalogDetail = ReturnType<typeof VaccineScheduleCatalog.toDetailJSON>;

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
    updatedAt: Date | null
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
    updatedAt: Date | null = null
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
    };
  }

  /** Dữ liệu trả về cho ứng dụng: mốc tiêm kèm thông tin các bệnh được phòng (row.disease_info gom qua bảng nối n - n). */
  static toDetailJSON(row: DbRow) {
    return {
      ...VaccineScheduleCatalog.fromRow(row).toJSON(),
      diseaseInfo: ((row.disease_info || []) as DbRow[]).map((d) => VaccineDiseaseInfo.toDetailJSON(d)),
    };
  }

  private static cacheRows: DbRow[] | null = null;
  private static cache: VaccineScheduleCatalog[] | null = null;

  /** Đọc (một lần) mọi mốc tiêm còn dùng kèm thông tin bệnh; dữ liệu tĩnh nên lưu đệm trong bộ nhớ. */
  private static async loadRows(): Promise<DbRow[]> {
    if (VaccineScheduleCatalog.cacheRows) return VaccineScheduleCatalog.cacheRows;
    const result = await pool.query(
      `SELECT c.*,
         COALESCE((SELECT json_agg(i.* ORDER BY i.disease_key)
                   FROM vaccine_schedule_catalog_diseases cd JOIN vaccine_disease_info i ON i.disease_key = cd.disease_key
                   WHERE cd.template_id = c.id), '[]'::json) AS disease_info
       FROM vaccine_schedule_catalog c
       WHERE c.is_deprecated = FALSE
       ORDER BY c.target_age_months, c.target_age_days, c.disease_name, c.dose_order`
    );
    VaccineScheduleCatalog.cacheRows = result.rows;
    return result.rows;
  }

  /** Toàn bộ mốc tiêm còn dùng. */
  static async findAll(): Promise<VaccineScheduleCatalog[]> {
    if (!VaccineScheduleCatalog.cache) VaccineScheduleCatalog.cache = (await VaccineScheduleCatalog.loadRows()).map((row) => VaccineScheduleCatalog.fromRow(row));
    return VaccineScheduleCatalog.cache;
  }

  /** Toàn bộ mốc tiêm còn dùng kèm thông tin bệnh, dạng dữ liệu trả về cho ứng dụng. */
  static async findAllDetails(): Promise<VaccineScheduleCatalogDetail[]> {
    return (await VaccineScheduleCatalog.loadRows()).map((row) => VaccineScheduleCatalog.toDetailJSON(row));
  }

  /** Các mốc đang áp dụng, dùng để sinh lịch tiêm cho một người. */
  static async findActive(): Promise<VaccineScheduleCatalog[]> {
    return (await VaccineScheduleCatalog.findAll()).filter((t) => t.isActive);
  }
}
