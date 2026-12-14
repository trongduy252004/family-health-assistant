import { Db, DbRow, toText } from './base';
import type { MedicalRecord } from './MedicalRecord';

export type LabFlag = 'high' | 'low' | 'normal';

export type LabResultInput = {
  testName: string;
  resultValue: string;
  unit?: string | null;
  referenceRange?: string | null;
  flag?: LabFlag | null;
};

/** Tự tính cờ Cao/Thấp từ khoảng tham chiếu dạng "3.9 - 6.4", "< 3.4", "> 1.0", "≤ 200". */
export const computeLabFlag = (value: string, referenceRange?: string | null): LabFlag | null => {
  const val = Number(String(value).replace(',', '.').replace(/[^\d.\-]/g, ''));
  if (!Number.isFinite(val) || !referenceRange) return null;
  const r = referenceRange.replace(/,/g, '.').replace(/\s+/g, '');
  const range = r.match(/^(-?\d+(?:\.\d+)?)[-–~](-?\d+(?:\.\d+)?)/);
  if (range) {
    const lo = Number(range[1]);
    const hi = Number(range[2]);
    return val < lo ? 'low' : val > hi ? 'high' : 'normal';
  }
  const lt = r.match(/^(?:<|≤|<=)(-?\d+(?:\.\d+)?)/);
  if (lt) return val > Number(lt[1]) ? 'high' : 'normal';
  const gt = r.match(/^(?:>|≥|>=)(-?\d+(?:\.\d+)?)/);
  if (gt) return val < Number(gt[1]) ? 'low' : 'normal';
  return null;
};

/** Một chỉ số trong phiếu kết quả xét nghiệm. */
export class LabResult {
  private id: string;
  private medicalRecordId: string;
  private medicalRecord: MedicalRecord | null;
  private testName: string;
  private resultValue: string;
  private unit: string | null;
  private referenceRange: string | null;
  private flag: LabFlag | null;
  private sortOrder: number;
  private createdAt: Date | null;

  constructor(row: DbRow) {
    this.id = row.id;
    this.medicalRecordId = row.medical_record_id;
    this.medicalRecord = row.medical_record ?? null;
    this.testName = row.test_name;
    this.resultValue = row.result_value;
    this.unit = row.unit ?? null;
    this.referenceRange = row.reference_range ?? null;
    this.flag = row.flag ?? null;
    this.sortOrder = row.sort_order ?? 0;
    this.createdAt = row.created_at ?? null;
  }

  getMedicalRecord(): MedicalRecord | null {
    return this.medicalRecord;
  }

  setMedicalRecord(record: MedicalRecord | null): void {
    this.medicalRecord = record;
  }

  toJSON() {
    const { medicalRecord, ...data } = this;
    return data;
  }

  /** Chuẩn hoá danh sách chỉ số gửi lên: bỏ dòng thiếu tên/giá trị, tự tính cờ, tối đa 60 chỉ số. */
  static normalize(raw: unknown): LabResultInput[] {
    if (!Array.isArray(raw)) return [];
    const clean = (v: unknown, max: number) => toText(String(v ?? '').replace(/\s+/g, ' '), max);
    return raw
      .map((r: any): LabResultInput | null => {
        const testName = clean(r?.testName, 150);
        const resultValue = clean(r?.resultValue, 50);
        if (!testName || !resultValue) return null;
        const referenceRange = clean(r?.referenceRange, 80);
        const given = ['high', 'low', 'normal'].includes(r?.flag) ? (r.flag as LabFlag) : null;
        return {
          testName,
          resultValue,
          unit: clean(r?.unit, 30),
          referenceRange,
          flag: computeLabFlag(resultValue, referenceRange) ?? given,
        };
      })
      .filter((r): r is LabResultInput => r !== null)
      .slice(0, 60);
  }

  /** Thay toàn bộ chỉ số xét nghiệm của bệnh án. */
  static async replaceForRecord(db: Db, medicalRecordId: string, items: LabResultInput[]): Promise<void> {
    await db.query('DELETE FROM lab_results WHERE medical_record_id = $1', [medicalRecordId]);
    for (let i = 0; i < items.length; i++) {
      const r = items[i];
      await db.query(
        `INSERT INTO lab_results (medical_record_id, test_name, result_value, unit, reference_range, flag, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [medicalRecordId, r.testName, r.resultValue, r.unit || null, r.referenceRange || null, r.flag || null, i]
      );
    }
  }
}
