import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Một hồ sơ sức khoẻ trong gia đình: người có tài khoản hoặc người phụ thuộc (bảng family_members).
 * Bảng: family_members. Bản Java tương ứng với backend/src/models/FamilyMember.ts (TypeScript).
 */
public class FamilyMember {
    protected String id;  // khoá chính, UUID tự sinh
    protected Family family;  // family_id → families.id
    protected User user;  // user_id → users.id
    protected String displayName;
    protected String role;
    protected boolean isDependent;
    protected User manager;  // managed_by → users.id
    protected String relationship;
    protected LocalDate dateOfBirth;
    protected LocalDateTime joinedAt;
    protected List<String> managerIds;
    protected List<String> vaccineHiddenDiseases;

    public FamilyMember() {
    }

    public FamilyMember(Family family, User user, String displayName, String role, boolean isDependent, User manager, String relationship, LocalDate dateOfBirth, LocalDateTime joinedAt, List<String> managerIds, List<String> vaccineHiddenDiseases) {
        this.family = family;
        this.user = user;
        this.displayName = displayName;
        this.role = role;
        this.isDependent = isDependent;
        this.manager = manager;
        this.relationship = relationship;
        this.dateOfBirth = dateOfBirth;
        this.joinedAt = joinedAt;
        this.managerIds = managerIds;
        this.vaccineHiddenDiseases = vaccineHiddenDiseases;
    }
}
