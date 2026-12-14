import { pool } from '../config/db';
import { DbRow } from './base';
import { VaccineScheduleCatalog } from './VaccineScheduleCatalog';

/** Thông tin một bệnh có vắc-xin phòng (nguồn: Bộ Y tế / VNVC). */
export class VaccineDiseaseInfo {
  private diseaseKey: string;
  private summary: string | null;
  private transmission: string | null;
  private concern: string | null;
  private causativeAgent: string | null;
  private recommendedAge: string | null;
  private vaccineScheduleDetail: string | null;
  private strainDetails: string | null;
  private sourceUrl: string | null;
  private updatedAt: Date | null;
  private catalogTemplates: VaccineScheduleCatalog[];

  constructor(row: DbRow) {
    this.diseaseKey = row.disease_key;
    this.summary = row.summary ?? null;
    this.transmission = row.transmission ?? null;
    this.concern = row.concern ?? null;
    this.causativeAgent = row.causative_agent ?? null;
    this.recommendedAge = row.recommended_age ?? null;
    this.vaccineScheduleDetail = row.vaccine_schedule_detail ?? null;
    this.strainDetails = row.strain_details ?? null;
    this.sourceUrl = row.source_url ?? null;
    this.updatedAt = row.updated_at ?? null;
    this.catalogTemplates = (row.catalog_templates || []).map((t: DbRow) => new VaccineScheduleCatalog(t));
  }

  getCatalogTemplates(): VaccineScheduleCatalog[] {
    return this.catalogTemplates;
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
    VaccineDiseaseInfo.cache = result.rows.map((row) => new VaccineDiseaseInfo(row));
    return VaccineDiseaseInfo.cache;
  }
}
