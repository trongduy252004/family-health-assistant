import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * Người dùng có tài khoản đăng nhập (bảng users).
 * Bảng: users. Bản Java tương ứng với backend/src/models/User.ts (TypeScript).
 */
public class User {
    protected String id;  // khoá chính, UUID tự sinh
    protected String fullName;
    protected String email;
    protected String phone;
    protected String passwordHash;
    protected LocalDate dateOfBirth;
    protected String gender;
    protected String bloodType;
    protected double height;
    protected double weight;
    protected String allergies;
    protected String underlyingConditions;
    protected String emergencyPhone;
    protected String emergencyContactName;
    protected String avatarUrl;
    protected String otpCode;
    protected LocalDateTime otpExpiresAt;
    protected boolean isVerified;
    protected boolean isDeleted;
    protected LocalDateTime deletedAt;
    protected LocalDateTime createdAt;
    protected LocalDateTime updatedAt;

    public User() {
    }

    public User(String fullName, String email, String phone, String passwordHash, LocalDate dateOfBirth, String gender, String bloodType, double height, double weight, String allergies, String underlyingConditions, String emergencyPhone, String emergencyContactName, String avatarUrl, String otpCode, LocalDateTime otpExpiresAt, boolean isVerified, boolean isDeleted, LocalDateTime deletedAt, LocalDateTime createdAt, LocalDateTime updatedAt) {
        this.fullName = fullName;
        this.email = email;
        this.phone = phone;
        this.passwordHash = passwordHash;
        this.dateOfBirth = dateOfBirth;
        this.gender = gender;
        this.bloodType = bloodType;
        this.height = height;
        this.weight = weight;
        this.allergies = allergies;
        this.underlyingConditions = underlyingConditions;
        this.emergencyPhone = emergencyPhone;
        this.emergencyContactName = emergencyContactName;
        this.avatarUrl = avatarUrl;
        this.otpCode = otpCode;
        this.otpExpiresAt = otpExpiresAt;
        this.isVerified = isVerified;
        this.isDeleted = isDeleted;
        this.deletedAt = deletedAt;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
    }
}
