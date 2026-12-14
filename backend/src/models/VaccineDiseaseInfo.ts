import { pool } from '../config/db';
import { DbRow } from './base';
import { VaccineScheduleCatalog } from './VaccineScheduleCatalog';

/**
 * Thông tin một bệnh có vắc-xin phòng, nguồn Bộ Y tế / VNVC (bảng vaccine_disease_info).
 * Quan hệ n - n với VaccineScheduleCatalog qua bảng nối vaccine_schedule_catalog_diseases,
 * nên không có cột khoá ngoại; danh sách catalogTemplates được nạp từ bảng nối.
 */
export class VaccineDiseaseInfo {
  protected diseaseKey: string; // disease_key (khoá chính)
  protected summary: string | null;
  protected transmission: string | null;
  protected concern: string | null;
  protected causativeAgent: string | null;
  protected recommendedAge: string | null;
  protected vaccineScheduleDetail: string | null;
  protected sourceUrl: string | null;
  protected strainDetails: string | null;
  protected updatedAt: Date | null;
  protected catalogTemplates: VaccineScheduleCatalog[]; // n - n qua vaccine_schedule_catalog_diseases

  constructor();
  constructor(
    diseaseKey: string,
    summary: string | null,
    transmission: string | null,
    concern: string | null,
    causativeAgent: string | null,
    recommendedAge: string | null,
    vaccineScheduleDetail: string | null,
    sourceUrl: string | null,
    strainDetails: string | null,
    updatedAt: Date | null,
    catalogTemplates: VaccineScheduleCatalog[]
  );
  constructor(
    diseaseKey = '',
    summary: string | null = null,
    transmission: string | null = null,
    concern: string | null = null,
    causativeAgent: string | null = null,
    recommendedAge: string | null = null,
    vaccineScheduleDetail: string | null = null,
    sourceUrl: string | null = null,
    strainDetails: string | null = null,
    updatedAt: Date | null = null,
    catalogTemplates: VaccineScheduleCatalog[] = []
  ) {
    this.diseaseKey = diseaseKey;
    this.summary = summary;
    this.transmission = transmission;
    this.concern = concern;
    this.causativeAgent = causativeAgent;
    this.recommendedAge = recommendedAge;
    this.vaccineScheduleDetail = vaccineScheduleDetail;
    this.sourceUrl = sourceUrl;
    this.strainDetails = strainDetails;
    this.updatedAt = updatedAt;
    this.catalogTemplates = catalogTemplates;
  }

  /** Ánh xạ một dòng của bảng vaccine_disease_info (kèm các mốc tiêm gom từ bảng nối) thành đối tượng. */
  static fromRow(row: DbRow): VaccineDiseaseInfo {
    return new VaccineDiseaseInfo(
      row.disease_key,
      row.summary ?? null,
      row.transmission ?? null,
      row.concern ?? null,
      row.causative_agent ?? null,
      row.recommended_age ?? null,
      row.vaccine_schedule_detail ?? null,
      row.source_url ?? null,
      row.strain_details ?? null,
      row.updated_at ?? null,
      (row.catalog_templates || []).map((t: DbRow) => VaccineScheduleCatalog.fromRow(t))
    );
  }

  getDiseaseKey(): string {
    return this.diseaseKey;
  }

  getCatalogTemplates(): VaccineScheduleCatalog[] {
    return this.catalogTemplates;
  }

  toJSON() {
    return {
      diseaseKey: this.diseaseKey,
      summary: this.summary,
      transmission: this.transmission,
      concern: this.concern,
      causativeAgent: this.causativeAgent,
      recommendedAge: this.recommendedAge,
      vaccineScheduleDetail: this.vaccineScheduleDetail,
      strainDetails: this.strainDetails,
      sourceUrl: this.sourceUrl,
      updatedAt: this.updatedAt,
      catalogTemplates: this.catalogTemplates,
    };
  }

  private static cache: VaccineDiseaseInfo[] | null = null;

  /** Mọi bệnh kèm các mốc tiêm chuẩn phòng bệnh đó (dữ liệu tĩnh, lưu đệm trong bộ nhớ). */
  static async findAll(): Promise<VaccineDiseaseInfo[]> {
    if (VaccineDiseaseInfo.cache) return VaccineDiseaseInfo.cache;
    const result = await pool.query(
      `SELECT i.*,
         COALESCE((SELECT json_agg(c.* ORDER BY c.plan_key, c.dose_order)
                   FROM vaccine_schedule_catalog_diseases cd JOIN vaccine_schedule_catalog c ON c.id = cd.template_id
                   WHERE cd.disease_key = i.disease_key AND c.is_deprecated = FALSE), '[]'::json) AS catalog_templates
       FROM vaccine_disease_info i ORDER BY i.disease_key`
    );
    VaccineDiseaseInfo.cache = result.rows.map((row) => VaccineDiseaseInfo.fromRow(row));
    return VaccineDiseaseInfo.cache;
  }
}
