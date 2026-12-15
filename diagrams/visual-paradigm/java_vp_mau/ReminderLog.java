import java.time.LocalDateTime;

/**
 * Một lần xác nhận đã làm / bỏ qua của một mốc nhắc (bảng reminder_logs).
 * Bảng: reminder_logs. Bản Java tương ứng với backend/src/models/ReminderLog.ts (TypeScript).
 */
public class ReminderLog {
    protected String id;  // khoá chính, UUID tự sinh
    protected Reminder reminder;  // reminder_id → reminders.id
    protected LocalDateTime scheduledTime;
    protected String status;
    protected LocalDateTime actionTime;

    public ReminderLog() {
    }

    public ReminderLog(Reminder reminder, LocalDateTime scheduledTime, String status, LocalDateTime actionTime) {
        this.reminder = reminder;
        this.scheduledTime = scheduledTime;
        this.status = status;
        this.actionTime = actionTime;
    }
}
