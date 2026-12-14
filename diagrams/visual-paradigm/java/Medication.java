import java.time.LocalDate;

/**
 * Một loại thuốc trong đơn thuốc (bảng medications).
 * Bảng: medications. Bản Java tương ứng với backend/src/models/Medication.ts (TypeScript).
 */
public class Medication {
    protected String id;  // khoá chính, UUID tự sinh
    protected Prescription prescription;  // prescription_id → prescriptions.id
    protected String name;
    protected String dosage;
    protected String frequency;
    protected String timing;  // cột JSONB
    protected String instructions;
    protected String totalQuantity;
    protected String usageInstructions;
    protected LocalDate startDate;
    protected LocalDate endDate;

    public Medication() {
    }

    public Medication(Prescription prescription, String name, String dosage, String frequency, String timing, String instructions, String totalQuantity, String usageInstructions, LocalDate startDate, LocalDate endDate) {
        this.prescription = prescription;
        this.name = name;
        this.dosage = dosage;
        this.frequency = frequency;
        this.timing = timing;
        this.instructions = instructions;
        this.totalQuantity = totalQuantity;
        this.usageInstructions = usageInstructions;
        this.startDate = startDate;
        this.endDate = endDate;
    }
}
