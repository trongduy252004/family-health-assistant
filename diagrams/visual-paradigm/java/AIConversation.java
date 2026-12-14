import java.time.LocalDateTime;

/**
 * Một tin nhắn trong cuộc trò chuyện giữa người dùng và trợ lý AI (bảng ai_conversations).
 * Bảng: ai_conversations. Bản Java tương ứng với backend/src/models/AIConversation.ts (TypeScript).
 */
public class AIConversation {
    protected String id;  // khoá chính, UUID tự sinh
    protected User user;  // user_id → users.id
    protected String role;
    protected String content;
    protected String intent;
    protected LocalDateTime createdAt;

    public AIConversation() {
    }

    public AIConversation(User user, String role, String content, String intent, LocalDateTime createdAt) {
        this.user = user;
        this.role = role;
        this.content = content;
        this.intent = intent;
        this.createdAt = createdAt;
    }
}
