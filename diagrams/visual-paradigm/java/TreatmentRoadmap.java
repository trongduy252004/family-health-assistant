import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Lộ trình điều trị dài ngày, có thể uống theo chu kỳ uống / nghỉ (bảng treatment_roadmaps).
 * Bảng: treatment_roadmaps. Bản Java tương ứng với backend/src/models/TreatmentRoadmap.ts (TypeScript).
 */
public class TreatmentRoadmap {
    protected String id;  // khoá chính, UUID tự sinh
    protected FamilyMember familyMember;  // family_member_id → family_members.id
    protected User creator;  // created_by → users.id
    protected String title;
    protected String diagnosis;
    protected LocalDate startDate;
    protected LocalDate endDate;
    protected int cycleDaysOn;
    protected int cycleDaysOff;
    protected String status;
    protected String notes;
    protected LocalDateTime createdAt;
    protected LocalDateTime updatedAt;
    protected List<TreatmentMedication> medications;  // hợp thành

    public TreatmentRoadmap() {
    }

    public TreatmentRoadmap(FamilyMember familyMember, User creator, String title, String diagnosis, LocalDate startDate, LocalDate endDate, int cycleDaysOn, int cycleDaysOff, String status, String notes, LocalDateTime createdAt, LocalDateTime updatedAt, List<TreatmentMedication> medications) {
        this.familyMember = familyMember;
        this.creator = creator;
        this.title = title;
        this.diagnosis = diagnosis;
        this.startDate = startDate;
        this.endDate = endDate;
        this.cycleDaysOn = cycleDaysOn;
        this.cycleDaysOff = cycleDaysOff;
        this.status = status;
        this.notes = notes;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
        this.medications = medications;
    }
}
