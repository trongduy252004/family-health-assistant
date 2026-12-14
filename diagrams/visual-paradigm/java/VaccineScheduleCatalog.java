import java.time.LocalDateTime;
import java.util.List;

/**
 * Một mốc tiêm trong lịch tiêm chủng chuẩn, Thông tư 52/2025/TT-BYT và vắc-xin dịch vụ (bảng vaccine_schedule_catalog).
 * Bảng: vaccine_schedule_catalog. Bản Java tương ứng với backend/src/models/VaccineScheduleCatalog.ts (TypeScript).
 */
public class VaccineScheduleCatalog {
    protected String id;  // khoá chính, UUID tự sinh
    protected String templateKey;
    protected String planKey;
    protected String diseaseName;
    protected List<String> diseaseKeys;
    protected String vaccineLabel;
    protected int doseOrder;
    protected int doseCount;
    protected String doseName;
    protected int targetAgeMonths;
    protected int targetAgeDays;
    protected String targetAgeGroup;
    protected String route;
    protected int advanceAlertDays;
    protected int recurrenceMonths;
    protected boolean isActive;
    protected boolean isDeprecated;
    protected LocalDateTime createdAt;
    protected LocalDateTime updatedAt;
    protected List<VaccineDiseaseInfo> diseaseInfo;  // n - n

    public VaccineScheduleCatalog() {
    }

    public VaccineScheduleCatalog(String templateKey, String planKey, String diseaseName, List<String> diseaseKeys, String vaccineLabel, int doseOrder, int doseCount, String doseName, int targetAgeMonths, int targetAgeDays, String targetAgeGroup, String route, int advanceAlertDays, int recurrenceMonths, boolean isActive, boolean isDeprecated, LocalDateTime createdAt, LocalDateTime updatedAt, List<VaccineDiseaseInfo> diseaseInfo) {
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
}
