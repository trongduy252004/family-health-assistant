import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Hồ sơ một lần khám chữa bệnh của thành viên gia đình (bảng medical_records).
 * Bảng: medical_records. Bản Java tương ứng với backend/src/models/MedicalRecord.ts (TypeScript).
 */
public class MedicalRecord {
    protected String id;  // khoá chính, UUID tự sinh
    protected FamilyMember familyMember;  // family_member_id → family_members.id
    protected User recorder;  // recorded_by → users.id
    protected String medicalFacility;
    protected String recordType;
    protected String reasonForVisit;
    protected String preliminaryDiagnosis;
    protected String doctorConclusion;
    protected String documentImageUrl;
    protected LocalDate examinationDate;
    protected String department;
    protected String doctorName;
    protected String icdCode;
    protected LocalDate followUpDate;
    protected LocalDate admissionDate;
    protected LocalDate dischargeDate;
    protected String details;  // cột JSONB
    protected LocalDateTime createdAt;
    protected LocalDateTime updatedAt;
    protected List<Prescription> prescriptions;  // hợp thành
    protected List<LabResult> labResults;  // hợp thành
    protected List<MedicalExpense> expenses;  // kết tập

    public MedicalRecord() {
    }

    public MedicalRecord(FamilyMember familyMember, User recorder, String medicalFacility, String recordType, String reasonForVisit, String preliminaryDiagnosis, String doctorConclusion, String documentImageUrl, LocalDate examinationDate, String department, String doctorName, String icdCode, LocalDate followUpDate, LocalDate admissionDate, LocalDate dischargeDate, String details, LocalDateTime createdAt, LocalDateTime updatedAt, List<Prescription> prescriptions, List<LabResult> labResults, List<MedicalExpense> expenses) {
        this.familyMember = familyMember;
        this.recorder = recorder;
        this.medicalFacility = medicalFacility;
        this.recordType = recordType;
        this.reasonForVisit = reasonForVisit;
        this.preliminaryDiagnosis = preliminaryDiagnosis;
        this.doctorConclusion = doctorConclusion;
        this.documentImageUrl = documentImageUrl;
        this.examinationDate = examinationDate;
        this.department = department;
        this.doctorName = doctorName;
        this.icdCode = icdCode;
        this.followUpDate = followUpDate;
        this.admissionDate = admissionDate;
        this.dischargeDate = dischargeDate;
        this.details = details;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
        this.prescriptions = prescriptions;
        this.labResults = labResults;
        this.expenses = expenses;
    }
}
