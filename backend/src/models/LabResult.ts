import { Db, DbRow, toText } from './base';
import { MedicalRecord } from './MedicalRecord';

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

/** Một chỉ số trong phiếu kết quả xét nghiệm (bảng lab_results). */
export class LabResult {
  protected id: string; // id UUID (khoá chính, tự sinh)
  protected medicalRecord: MedicalRecord | null; // medical_record_id → medical_records.id
  protected testName: string;
  protected resultValue: string;
  protected unit: string | null;
  protected referenceRange: string | null;
  protected flag: LabFlag | null;
  protected sortOrder: number;
  protected createdAt: Date | null;

  constructor();
  constructor(
    medicalRecord: MedicalRecord | null,
    testName: string,
    resultValue: string,
    unit: string | null,
    referenceRange: string | null,
    flag: LabFlag | null,
    sortOrder: number,
    createdAt: Date | null
  );
  constructor(
    medicalRecord: MedicalRecord | null = null,
    testName = '',
    resultValue = '',
    unit: string | null = null,
    referenceRange: string | null = null,
    flag: LabFlag | null = null,
    sortOrder = 0,
    createdAt: Date | null = null
  ) {
    this.id = '';
    this.medicalRecord = medicalRecord;
    this.testName = testName;
    this.resultValue = resultValue;
    this.unit = unit;
    this.referenceRange = referenceRange;
    this.flag = flag;
    this.sortOrder = sortOrder;
    this.createdAt = createdAt;
  }

  /** Ánh xạ một dòng của bảng lab_results thành đối tượng. */
  static fromRow(row: DbRow): LabResult {
    const result = new LabResult(
      row.medical_record_id ? MedicalRecord.fromRow({ id: row.medical_record_id }) : null,
      row.test_name,
      row.result_value,
      row.unit ?? null,
      row.reference_range ?? null,
      row.flag ?? null,
      row.sort_order ?? 0,
      row.created_at ?? null
    );
    result.id = row.id;
    return result;
  }

  getId(): string {
    return this.id;
  }

  getMedicalRecord(): MedicalRecord | null {
    return this.medicalRecord;
  }

  toJSON() {
    return {
      id: this.id,
      medicalRecordId: this.medicalRecord?.getId(),
      testName: this.testName,
      resultValue: this.resultValue,
      unit: this.unit,
      referenceRange: this.referenceRange,
      flag: this.flag,
      sortOrder: this.sortOrder,
      createdAt: this.createdAt,
    };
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
