import java.time.LocalDateTime;

/**
 * Một chỉ số trong phiếu kết quả xét nghiệm (bảng lab_results).
 * Bảng: lab_results. Bản Java tương ứng với backend/src/models/LabResult.ts (TypeScript).
 */
public class LabResult {
    protected String id;  // khoá chính, UUID tự sinh
    protected MedicalRecord medicalRecord;  // medical_record_id → medical_records.id
    protected String testName;
    protected String resultValue;
    protected String unit;
    protected String referenceRange;
    protected String flag;
    protected int sortOrder;
    protected LocalDateTime createdAt;

    public LabResult() {
    }

    public LabResult(MedicalRecord medicalRecord, String testName, String resultValue, String unit, String referenceRange, String flag, int sortOrder, LocalDateTime createdAt) {
        this.medicalRecord = medicalRecord;
        this.testName = testName;
        this.resultValue = resultValue;
        this.unit = unit;
        this.referenceRange = referenceRange;
        this.flag = flag;
        this.sortOrder = sortOrder;
        this.createdAt = createdAt;
    }
}
