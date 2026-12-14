import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * Một lần điểm danh uống thuốc theo lộ trình (bảng treatment_dose_logs).
 * Bảng: treatment_dose_logs. Bản Java tương ứng với backend/src/models/TreatmentDoseLog.ts (TypeScript).
 */
public class TreatmentDoseLog {
    protected String id;  // khoá chính, UUID tự sinh
    protected TreatmentRoadmap roadmap;  // roadmap_id → treatment_roadmaps.id
    protected TreatmentMedication medication;  // medication_id → treatment_medications.id
    protected LocalDate logDate;
    protected String timeSlot;
    protected String status;
    protected LocalDateTime loggedAt;

    public TreatmentDoseLog() {
    }

    public TreatmentDoseLog(TreatmentRoadmap roadmap, TreatmentMedication medication, LocalDate logDate, String timeSlot, String status, LocalDateTime loggedAt) {
        this.roadmap = roadmap;
        this.medication = medication;
        this.logDate = logDate;
        this.timeSlot = timeSlot;
        this.status = status;
        this.loggedAt = loggedAt;
    }
}
