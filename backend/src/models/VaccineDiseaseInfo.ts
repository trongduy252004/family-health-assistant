import { pool } from '../config/db';
import { DbRow } from './base';
import { VaccineScheduleCatalog } from './VaccineScheduleCatalog';

export type VaccineDiseaseInfoDetail = ReturnType<typeof VaccineDiseaseInfo.toDetailJSON>;

/**
 * Thông tin một bệnh có vắc-xin phòng, nguồn Bộ Y tế / VNVC (bảng vaccine_disease_info).
 * Quan hệ n - n với VaccineScheduleCatalog qua bảng nối vaccine_schedule_catalog_diseases,
 * nên không có cột khoá ngoại; các mốc tiêm liên quan được nạp từ bảng nối khi trả dữ liệu.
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
    updatedAt: Date | null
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
    updatedAt: Date | null = null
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
  }

  /** Ánh xạ một dòng của bảng vaccine_disease_info thành đối tượng. */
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
      row.updated_at ?? null
    );
  }

  getDiseaseKey(): string {
    return this.diseaseKey;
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
    };
  }

  /** Dữ liệu trả về cho ứng dụng: bệnh kèm các mốc tiêm phòng bệnh đó (row.catalog_templates gom qua bảng nối n - n). */
  static toDetailJSON(row: DbRow): object {
    return {
      ...VaccineDiseaseInfo.fromRow(row).toJSON(),
      catalogTemplates: ((row.catalog_templates || []) as DbRow[]).map((t) => VaccineScheduleCatalog.toDetailJSON(t)),
    };
  }

  private static cacheRows: DbRow[] | null = null;

  /** Mọi bệnh kèm các mốc tiêm chuẩn phòng bệnh đó, dạng dữ liệu trả về (dữ liệu tĩnh, lưu đệm trong bộ nhớ). */
  static async findAllDetails(): Promise<VaccineDiseaseInfoDetail[]> {
    if (VaccineDiseaseInfo.cacheRows) return VaccineDiseaseInfo.cacheRows.map((row) => VaccineDiseaseInfo.toDetailJSON(row));
    const result = await pool.query(
      `SELECT i.*,
         COALESCE((SELECT json_agg(c.* ORDER BY c.plan_key, c.dose_order)
                   FROM vaccine_schedule_catalog_diseases cd JOIN vaccine_schedule_catalog c ON c.id = cd.template_id
                   WHERE cd.disease_key = i.disease_key AND c.is_deprecated = FALSE), '[]'::json) AS catalog_templates
       FROM vaccine_disease_info i ORDER BY i.disease_key`
    );
    VaccineDiseaseInfo.cacheRows = result.rows;
    return result.rows.map((row) => VaccineDiseaseInfo.toDetailJSON(row));
  }
}
