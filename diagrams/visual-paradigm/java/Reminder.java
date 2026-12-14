import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;

/**
 * Lịch nhắc: uống thuốc, tái khám, tiêm chủng, đo chỉ số.
 * Bảng: reminders. Bản Java tương ứng với backend/src/models/Reminder.ts (TypeScript).
 */
public class Reminder {
    protected String id;  // khoá chính, UUID tự sinh
    protected FamilyMember familyMember;  // family_member_id → family_members.id
    protected User creator;  // created_by → users.id
    protected MedicalRecord medicalRecord;  // medical_record_id → medical_records.id
    protected String reminderType;
    protected String title;
    protected String notes;
    protected String frequencyType;
    protected List<LocalTime> reminderTimes;
    protected List<Integer> customDays;
    protected LocalDate startDate;
    protected LocalDate endDate;
    protected boolean isActive;
    protected LocalDateTime createdAt;
    protected List<ReminderLog> recentLogs;  // hợp thành

    public Reminder() {
    }

    public Reminder(FamilyMember familyMember, User creator, MedicalRecord medicalRecord, String reminderType, String title, String notes, String frequencyType, List<LocalTime> reminderTimes, List<Integer> customDays, LocalDate startDate, LocalDate endDate, boolean isActive, LocalDateTime createdAt, List<ReminderLog> recentLogs) {
        this.familyMember = familyMember;
        this.creator = creator;
        this.medicalRecord = medicalRecord;
        this.reminderType = reminderType;
        this.title = title;
        this.notes = notes;
        this.frequencyType = frequencyType;
        this.reminderTimes = reminderTimes;
        this.customDays = customDays;
        this.startDate = startDate;
        this.endDate = endDate;
        this.isActive = isActive;
        this.createdAt = createdAt;
        this.recentLogs = recentLogs;
    }
}
