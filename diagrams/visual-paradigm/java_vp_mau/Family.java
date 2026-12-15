import java.time.LocalDateTime;

/**
 * Nhóm gia đình (bảng families).
 * Bảng: families. Bản Java tương ứng với backend/src/models/Family.ts (TypeScript).
 */
public class Family {
    protected String id;  // khoá chính, UUID tự sinh
    protected String name;
    protected String inviteCode;
    protected User creator;  // created_by → users.id
    protected LocalDateTime createdAt;

    public Family() {
    }

    public Family(String name, String inviteCode, User creator, LocalDateTime createdAt) {
        this.name = name;
        this.inviteCode = inviteCode;
        this.creator = creator;
        this.createdAt = createdAt;
    }
}
