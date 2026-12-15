import java.time.LocalDateTime;

/**
 * Một lần đo chỉ số sinh hiệu (bảng vital_signs).
 * Bảng: vital_signs. Bản Java tương ứng với backend/src/models/VitalSign.ts (TypeScript).
 */
public class VitalSign {
    protected String id;  // khoá chính, UUID tự sinh
    protected FamilyMember familyMember;  // family_member_id → family_members.id
    protected User recorder;  // recorded_by → users.id
    protected int systolicBp;
    protected int diastolicBp;
    protected double bloodGlucose;
    protected String glucoseState;
    protected int heartRate;
    protected double temperature;
    protected int spo2;
    protected double height;
    protected double weight;
    protected double bmi;
    protected String customVitalName;
    protected String customVitalValue;
    protected String warningLevel;
    protected String notes;
    protected LocalDateTime measuredAt;

    public VitalSign() {
    }

    public VitalSign(FamilyMember familyMember, User recorder, int systolicBp, int diastolicBp, double bloodGlucose, String glucoseState, int heartRate, double temperature, int spo2, double height, double weight, double bmi, String customVitalName, String customVitalValue, String warningLevel, String notes, LocalDateTime measuredAt) {
        this.familyMember = familyMember;
        this.recorder = recorder;
        this.systolicBp = systolicBp;
        this.diastolicBp = diastolicBp;
        this.bloodGlucose = bloodGlucose;
        this.glucoseState = glucoseState;
        this.heartRate = heartRate;
        this.temperature = temperature;
        this.spo2 = spo2;
        this.height = height;
        this.weight = weight;
        this.bmi = bmi;
        this.customVitalName = customVitalName;
        this.customVitalValue = customVitalValue;
        this.warningLevel = warningLevel;
        this.notes = notes;
        this.measuredAt = measuredAt;
    }
}
