import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * Một mũi tiêm trong sổ tiêm chủng của một thành viên (bảng vaccine_schedules).
 * Bảng: vaccine_schedules. Bản Java tương ứng với backend/src/models/VaccineSchedule.ts (TypeScript).
 */
public class VaccineSchedule {
    protected String id;  // khoá chính, UUID tự sinh
    protected FamilyMember familyMember;  // family_member_id → family_members.id
    protected MedicalRecord medicalRecord;  // medical_record_id → medical_records.id
    protected VaccineScheduleCatalog catalogTemplate;  // catalog_template_id → vaccine_schedule_catalog.id
    protected String vaccineName;
    protected String diseasePrevented;
    protected int doseOrder;
    protected String doseName;
    protected int targetAgeMonths;
    protected String targetAgeGroup;
    protected LocalDate scheduledDate;
    protected String status;
    protected LocalDate administeredDate;
    protected String administeredLocation;
    protected String batchNumber;
    protected String notes;
    protected int advanceAlertDays;
    protected int recurrenceMonths;
    protected LocalDateTime createdAt;
    protected LocalDateTime updatedAt;

    public VaccineSchedule() {
    }

    public VaccineSchedule(FamilyMember familyMember, MedicalRecord medicalRecord, VaccineScheduleCatalog catalogTemplate, String vaccineName, String diseasePrevented, int doseOrder, String doseName, int targetAgeMonths, String targetAgeGroup, LocalDate scheduledDate, String status, LocalDate administeredDate, String administeredLocation, String batchNumber, String notes, int advanceAlertDays, int recurrenceMonths, LocalDateTime createdAt, LocalDateTime updatedAt) {
        this.familyMember = familyMember;
        this.medicalRecord = medicalRecord;
        this.catalogTemplate = catalogTemplate;
        this.vaccineName = vaccineName;
        this.diseasePrevented = diseasePrevented;
        this.doseOrder = doseOrder;
        this.doseName = doseName;
        this.targetAgeMonths = targetAgeMonths;
        this.targetAgeGroup = targetAgeGroup;
        this.scheduledDate = scheduledDate;
        this.status = status;
        this.administeredDate = administeredDate;
        this.administeredLocation = administeredLocation;
        this.batchNumber = batchNumber;
        this.notes = notes;
        this.advanceAlertDays = advanceAlertDays;
        this.recurrenceMonths = recurrenceMonths;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
    }
}
