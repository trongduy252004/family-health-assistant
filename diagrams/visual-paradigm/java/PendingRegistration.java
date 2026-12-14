import java.time.LocalDateTime;

/**
 * Đăng ký đang chờ nhập mã OTP, chưa thành tài khoản (bảng pending_registrations).
 * Bảng: pending_registrations. Bản Java tương ứng với backend/src/models/PendingRegistration.ts (TypeScript).
 */
public class PendingRegistration {
    protected String email;  // khoá chính
    protected String fullName;
    protected String phone;
    protected String passwordHash;
    protected String otpCode;
    protected LocalDateTime otpExpiresAt;
    protected LocalDateTime createdAt;

    public PendingRegistration() {
    }

    public PendingRegistration(String email, String fullName, String phone, String passwordHash, String otpCode, LocalDateTime otpExpiresAt, LocalDateTime createdAt) {
        this.email = email;
        this.fullName = fullName;
        this.phone = phone;
        this.passwordHash = passwordHash;
        this.otpCode = otpCode;
        this.otpExpiresAt = otpExpiresAt;
        this.createdAt = createdAt;
    }
}
