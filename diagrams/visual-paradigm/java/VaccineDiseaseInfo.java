import java.time.LocalDateTime;
import java.util.List;

/**
 * Thông tin một bệnh có vắc-xin phòng, nguồn Bộ Y tế / VNVC (bảng vaccine_disease_info).
 * Bảng: vaccine_disease_info. Bản Java tương ứng với backend/src/models/VaccineDiseaseInfo.ts (TypeScript).
 */
public class VaccineDiseaseInfo {
    protected String diseaseKey;  // khoá chính
    protected String summary;
    protected String transmission;
    protected String concern;
    protected String causativeAgent;
    protected String recommendedAge;
    protected String vaccineScheduleDetail;
    protected String sourceUrl;
    protected String strainDetails;
    protected LocalDateTime updatedAt;
    protected List<VaccineScheduleCatalog> catalogTemplates;  // n - n

    public VaccineDiseaseInfo() {
    }

    public VaccineDiseaseInfo(String diseaseKey, String summary, String transmission, String concern, String causativeAgent, String recommendedAge, String vaccineScheduleDetail, String sourceUrl, String strainDetails, LocalDateTime updatedAt, List<VaccineScheduleCatalog> catalogTemplates) {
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
}
