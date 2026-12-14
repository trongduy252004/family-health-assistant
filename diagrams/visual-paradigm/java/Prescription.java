import java.time.LocalDateTime;
import java.util.List;

/**
 * Đơn thuốc của một lần khám, gồm nhiều loại thuốc (bảng prescriptions).
 * Bảng: prescriptions. Bản Java tương ứng với backend/src/models/Prescription.ts (TypeScript).
 */
public class Prescription {
    protected String id;  // khoá chính, UUID tự sinh
    protected MedicalRecord medicalRecord;  // medical_record_id → medical_records.id
    protected String prescriptionName;
    protected LocalDateTime createdAt;
    protected List<Medication> medications;  // hợp thành

    public Prescription() {
    }

    public Prescription(MedicalRecord medicalRecord, String prescriptionName, LocalDateTime createdAt, List<Medication> medications) {
        this.medicalRecord = medicalRecord;
        this.prescriptionName = prescriptionName;
        this.createdAt = createdAt;
        this.medications = medications;
    }
}
