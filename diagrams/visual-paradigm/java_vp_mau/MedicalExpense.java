import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * Khoản chi phí khám chữa bệnh do gia đình tự chi trả (bảng medical_expenses).
 * Bảng: medical_expenses. Bản Java tương ứng với backend/src/models/MedicalExpense.ts (TypeScript).
 */
public class MedicalExpense {
    protected String id;  // khoá chính, UUID tự sinh
    protected MedicalRecord medicalRecord;  // medical_record_id → medical_records.id
    protected FamilyMember familyMember;  // family_member_id → family_members.id
    protected String category;
    protected double consultationFee;
    protected double labTestFee;
    protected double medicineFee;
    protected double insuranceCovered;
    protected double totalAmount;
    protected LocalDate expenseDate;
    protected String notes;
    protected String receiptUrl;
    protected LocalDateTime createdAt;

    public MedicalExpense() {
    }

    public MedicalExpense(MedicalRecord medicalRecord, FamilyMember familyMember, String category, double consultationFee, double labTestFee, double medicineFee, double insuranceCovered, double totalAmount, LocalDate expenseDate, String notes, String receiptUrl, LocalDateTime createdAt) {
        this.medicalRecord = medicalRecord;
        this.familyMember = familyMember;
        this.category = category;
        this.consultationFee = consultationFee;
        this.labTestFee = labTestFee;
        this.medicineFee = medicineFee;
        this.insuranceCovered = insuranceCovered;
        this.totalAmount = totalAmount;
        this.expenseDate = expenseDate;
        this.notes = notes;
        this.receiptUrl = receiptUrl;
        this.createdAt = createdAt;
    }
}
