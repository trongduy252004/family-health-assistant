import java.time.LocalDateTime;

/**
 * Thuốc trong một lộ trình điều trị (bảng treatment_medications).
 * Bảng: treatment_medications. Bản Java tương ứng với backend/src/models/TreatmentMedication.ts (TypeScript).
 */
public class TreatmentMedication {
    protected String id;  // khoá chính, UUID tự sinh
    protected TreatmentRoadmap roadmap;  // roadmap_id → treatment_roadmaps.id
    protected String name;
    protected String dosage;
    protected String timing;  // cột JSONB
    protected String instructions;
    protected int advanceAlertMinutes;
    protected LocalDateTime createdAt;

    public TreatmentMedication() {
    }

    public TreatmentMedication(TreatmentRoadmap roadmap, String name, String dosage, String timing, String instructions, int advanceAlertMinutes, LocalDateTime createdAt) {
        this.roadmap = roadmap;
        this.name = name;
        this.dosage = dosage;
        this.timing = timing;
        this.instructions = instructions;
        this.advanceAlertMinutes = advanceAlertMinutes;
        this.createdAt = createdAt;
    }
}
