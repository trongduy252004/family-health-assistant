import { pool } from '../config/db';
import { DateString, Db, DbRow, toDateString } from './base';
import { Family } from './Family';
import { User } from './User';

export type FamilyRole = 'owner' | 'deputy' | 'member';

export type DependentInput = {
  familyId: string;
  displayName: string;
  relationship?: string | null;
  dateOfBirth?: DateString | null;
  managerIds: string[];
};

export type PermissionResult = { allowed: boolean; reason?: string };

/** Ngày sinh hợp lệ: từ 01/01/1900 đến hôm nay (khớp ràng buộc trong CSDL). */
export const isValidBirthDate = (value: string): boolean => {
  const date = new Date(value);
  return !isNaN(date.getTime()) && date <= new Date() && date >= new Date('1900-01-01T00:00:00Z');
};

/** Thông tin thành viên kèm tên nhóm, ảnh đại diện và tên người quản lý. */
const SELECT_MEMBER_SQL = `
  SELECT fm.id, fm.family_id, fm.user_id, fm.display_name, fm.role, fm.is_dependent, fm.managed_by,
    CASE
      WHEN COALESCE(array_length(fm.manager_ids, 1), 0) > 0 THEN fm.manager_ids
      WHEN fm.managed_by IS NOT NULL THEN ARRAY[fm.managed_by]::uuid[]
      ELSE '{}'::uuid[]
    END AS manager_ids,
    fm.relationship, fm.joined_at, fm.vaccine_hidden_diseases,
    COALESCE(fm.date_of_birth, u.date_of_birth) AS date_of_birth,
    u.avatar_url,
    f.name AS family_name,
    f.invite_code,
    CASE WHEN fm.family_id IS NULL THEN NULL ELSE COALESCE(mgr.display_name, mu.full_name, 'Trưởng nhóm') END AS manager_name
  FROM family_members fm
  LEFT JOIN families f ON f.id = fm.family_id
  LEFT JOIN users u ON u.id = fm.user_id
  LEFT JOIN users mu ON mu.id = fm.managed_by
  LEFT JOIN family_members mgr ON mgr.user_id = fm.managed_by AND mgr.family_id = fm.family_id`;

const ORDER_SQL = `ORDER BY CASE fm.role WHEN 'owner' THEN 1 WHEN 'deputy' THEN 2 ELSE 3 END, fm.is_dependent ASC, fm.joined_at ASC`;

/**
 * Một hồ sơ sức khoẻ trong gia đình: người có tài khoản hoặc người phụ thuộc (bảng family_members).
 * Tên nhóm, mã mời, ảnh đại diện, tên người quản lý không phải cột của bảng này:
 * chúng nằm trong các đối tượng được tham chiếu (family, user, manager) nạp từ câu JOIN.
 */
export class FamilyMember {
  protected id: string; // id UUID (khoá chính, tự sinh)
  protected family: Family | null; // family_id → families.id
  protected user: User | null; // user_id → users.id (null nếu là người phụ thuộc)
  protected displayName: string;
  protected role: FamilyRole;
  protected isDependent: boolean;
  protected manager: User | null; // managed_by → users.id
  protected relationship: string | null;
  protected dateOfBirth: DateString | null;
  protected joinedAt: Date | null;
  protected managerIds: string[]; // cột manager_ids UUID[]
  protected vaccineHiddenDiseases: string[]; // cột vaccine_hidden_diseases TEXT[]

  constructor();
  constructor(
    family: Family | null,
    user: User | null,
    displayName: string,
    role: FamilyRole,
    isDependent: boolean,
    manager: User | null,
    relationship: string | null,
    dateOfBirth: DateString | null,
    joinedAt: Date | null,
    managerIds: string[],
    vaccineHiddenDiseases: string[]
  );
  constructor(
    family: Family | null = null,
    user: User | null = null,
    displayName = '',
    role: FamilyRole = 'member',
    isDependent = false,
    manager: User | null = null,
    relationship: string | null = null,
    dateOfBirth: DateString | null = null,
    joinedAt: Date | null = null,
    managerIds: string[] = [],
    vaccineHiddenDiseases: string[] = []
  ) {
    this.id = '';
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

  /**
   * Ánh xạ một dòng của SELECT_MEMBER_SQL thành đối tượng. Các khoá ngoại thành đối tượng tham chiếu,
   * kèm cột lấy từ bảng JOIN (tên và mã mời của nhóm, ảnh đại diện, tên người quản lý).
   */
  static fromRow(row: DbRow): FamilyMember {
    const member = new FamilyMember(
      row.family_id ? Family.fromRow({ id: row.family_id, name: row.family_name ?? null, invite_code: row.invite_code ?? null }) : null,
      row.user_id ? User.fromRow({ id: row.user_id, avatar_url: row.avatar_url ?? null }) : null,
      row.display_name,
      row.role || 'member',
      Boolean(row.is_dependent),
      row.managed_by ? User.fromRow({ id: row.managed_by, full_name: row.manager_name ?? null }) : null,
      row.relationship ?? null,
      toDateString(row.date_of_birth),
      row.joined_at ?? null,
      Array.isArray(row.manager_ids) ? row.manager_ids : [],
      row.vaccine_hidden_diseases || []
    );
    member.id = row.id;
    return member;
  }

  getId(): string {
    return this.id;
  }

  getFamily(): Family | null {
    return this.family;
  }

  getUser(): User | null {
    return this.user;
  }

  getManager(): User | null {
    return this.manager;
  }

  getFamilyId(): string | null {
    return this.family?.getId() ?? null;
  }

  getUserId(): string | null {
    return this.user?.getId() ?? null;
  }

  getDisplayName(): string {
    return this.displayName;
  }

  getRole(): FamilyRole {
    return this.role;
  }

  getIsDependent(): boolean {
    return this.isDependent;
  }

  getRelationship(): string | null {
    return this.relationship;
  }

  getFamilyName(): string | null {
    return this.family?.getName() ?? null;
  }

  getDateOfBirth(): DateString | null {
    return this.dateOfBirth;
  }

  /** Các bệnh (phác đồ chuẩn) người dùng không theo dõi trong sổ tiêm chủng. */
  getVaccineHiddenDiseases(): string[] {
    return this.vaccineHiddenDiseases;
  }

  /** Danh sách người quản lý (user id); hồ sơ cũ chỉ có managed_by. */
  getManagerIds(): string[] {
    if (this.managerIds.length) return this.managerIds;
    return this.manager ? [this.manager.getId()] : [];
  }

  /** Người dùng (hoặc hồ sơ thành viên của họ) có là người quản lý hồ sơ phụ thuộc này không. */
  isManagedBy(userId: string | undefined, memberId?: string | null): boolean {
    const ids = [userId, memberId].filter(Boolean) as string[];
    return ids.some((id) => this.manager?.getId() === id || this.managerIds.includes(id));
  }

  /** Dữ liệu gửi cho ứng dụng (giữ nguyên định dạng API cũ: khoá ngoại dạng id, kèm tên nhóm và người quản lý). */
  toJSON() {
    return {
      id: this.id,
      familyId: this.getFamilyId(),
      userId: this.getUserId(),
      displayName: this.displayName,
      role: this.role,
      isDependent: this.isDependent,
      managedBy: this.manager?.getId() ?? null,
      managerIds: this.managerIds,
      relationship: this.relationship,
      dateOfBirth: this.dateOfBirth,
      joinedAt: this.joinedAt,
      vaccineHiddenDiseases: this.vaccineHiddenDiseases,
      avatarUrl: this.user?.getAvatarUrl() ?? null,
      familyName: this.getFamilyName(),
      inviteCode: this.family?.getInviteCode() ?? null,
      // Hồ sơ trong nhóm mà chưa có người quản lý riêng thì do Trưởng nhóm quản lý
      managerName: this.family ? (this.manager?.getFullName() ?? 'Trưởng nhóm') : null,
    };
  }

  // ---------------------------------------------------------------------------
  // Truy vấn
  // ---------------------------------------------------------------------------

  static async findById(id: string, db: Db = pool): Promise<FamilyMember | null> {
    const result = await db.query(`${SELECT_MEMBER_SQL} WHERE fm.id = $1`, [id]);
    return result.rows[0] ? FamilyMember.fromRow(result.rows[0]) : null;
  }

  /** Tìm theo mã hồ sơ, hoặc theo user id của người có tài khoản. */
  static async findByIdOrUser(idOrUserId: string): Promise<FamilyMember | null> {
    const result = await pool.query(`${SELECT_MEMBER_SQL} WHERE fm.id = $1 OR fm.user_id = $1 ORDER BY (fm.id = $1) DESC LIMIT 1`, [
      idOrUserId,
    ]);
    return result.rows[0] ? FamilyMember.fromRow(result.rows[0]) : null;
  }

  /** Hồ sơ của một người dùng trong một nhóm. */
  static async findInFamily(familyId: string, userId: string | undefined): Promise<FamilyMember | null> {
    if (!familyId || !userId) return null;
    const result = await pool.query(`${SELECT_MEMBER_SQL} WHERE fm.family_id = $1 AND fm.user_id = $2`, [familyId, userId]);
    return result.rows[0] ? FamilyMember.fromRow(result.rows[0]) : null;
  }

  /** Người dùng đã có hồ sơ sức khoẻ nào chưa (tài khoản đã dùng thật). */
  static async existsForUser(userId: string): Promise<boolean> {
    const result = await pool.query('SELECT 1 FROM family_members WHERE user_id = $1 LIMIT 1', [userId]);
    return result.rows.length > 0;
  }

  /** Hồ sơ của người dùng ở nhóm gia đình đang còn tồn tại (mỗi người chỉ ở một nhóm). */
  static async findCurrentMembership(userId: string): Promise<FamilyMember | null> {
    const result = await pool.query(`${SELECT_MEMBER_SQL} WHERE fm.user_id = $1 AND f.id IS NOT NULL LIMIT 1`, [userId]);
    return result.rows[0] ? FamilyMember.fromRow(result.rows[0]) : null;
  }

  static async listByFamily(familyId: string): Promise<FamilyMember[]> {
    const result = await pool.query(`${SELECT_MEMBER_SQL} WHERE fm.family_id = $1 ${ORDER_SQL}`, [familyId]);
    return result.rows.map((row) => FamilyMember.fromRow(row));
  }

  /** Các hồ sơ người dùng được xem: cả nhóm gia đình, hoặc hồ sơ cá nhân nếu chưa vào nhóm. */
  static async listForUser(userId: string, fullName: string): Promise<FamilyMember[]> {
    const result = await pool.query(
      `${SELECT_MEMBER_SQL}
       WHERE fm.family_id IN (
         SELECT family_id FROM family_members
         WHERE family_id IS NOT NULL AND (user_id = $1 OR managed_by = $1 OR $1 = ANY(COALESCE(manager_ids, '{}'::uuid[])))
       ) ${ORDER_SQL}`,
      [userId]
    );
    if (result.rows.length) return result.rows.map((row) => FamilyMember.fromRow(row));
    return [await FamilyMember.ensurePersonal(userId, fullName)];
  }

  /** Người dùng có thuộc (hoặc quản lý hồ sơ trong) nhóm này không. */
  static async canViewFamily(familyId: string, userId: string): Promise<boolean> {
    const result = await pool.query(
      `SELECT 1 FROM family_members
       WHERE family_id = $1 AND (user_id = $2 OR managed_by = $2 OR $2 = ANY(COALESCE(manager_ids, '{}'::uuid[]))) LIMIT 1`,
      [familyId, userId]
    );
    return result.rows.length > 0;
  }

  /** Người dùng được xem hồ sơ này: hồ sơ của mình, mình quản lý, hoặc cùng nhóm gia đình. */
  static async canView(memberId: string, userId: string): Promise<boolean> {
    const result = await pool.query(
      `SELECT 1 FROM family_members fm
       WHERE fm.id = $1 AND (
         fm.user_id = $2 OR fm.managed_by = $2 OR $2 = ANY(COALESCE(fm.manager_ids, '{}'::uuid[]))
         OR fm.family_id IN (
           SELECT family_id FROM family_members
           WHERE family_id IS NOT NULL AND (user_id = $2 OR managed_by = $2 OR $2 = ANY(COALESCE(manager_ids, '{}'::uuid[])))
         ))`,
      [memberId, userId]
    );
    return result.rows.length > 0;
  }

  /** Số người còn lại trong nhóm (có tài khoản, không tính người phụ thuộc). */
  static async countIndependent(familyId: string, excludeMemberId?: string): Promise<number> {
    const result = await pool.query(
      `SELECT COUNT(*)::int AS total FROM family_members WHERE family_id = $1 AND is_dependent = FALSE AND id IS DISTINCT FROM $2`,
      [familyId, excludeMemberId || null]
    );
    return result.rows[0].total;
  }

  /** Thành viên có tài khoản để kế nhiệm: Phó nhóm trước, rồi Thành viên, ai vào trước được ưu tiên. */
  static async listSuccessors(familyId: string, excludeMemberId: string): Promise<FamilyMember[]> {
    const result = await pool.query(
      `${SELECT_MEMBER_SQL} WHERE fm.family_id = $1 AND fm.id <> $2 AND fm.is_dependent = FALSE
       ORDER BY CASE fm.role WHEN 'deputy' THEN 1 WHEN 'member' THEN 2 ELSE 3 END, fm.joined_at ASC`,
      [familyId, excludeMemberId]
    );
    return result.rows.map((row) => FamilyMember.fromRow(row));
  }

  static async listDependents(familyId: string): Promise<FamilyMember[]> {
    const result = await pool.query(`${SELECT_MEMBER_SQL} WHERE fm.family_id = $1 AND fm.is_dependent = TRUE`, [familyId]);
    return result.rows.map((row) => FamilyMember.fromRow(row));
  }

  /** Lọc ra user id của những người có tài khoản trong nhóm (nhận cả mã hồ sơ lẫn user id). */
  static async resolveManagerUserIds(familyId: string, ids: string[]): Promise<string[]> {
    const uuids = ids.filter((id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id)));
    if (!uuids.length) return [];
    const result = await pool.query(
      `SELECT user_id FROM family_members
       WHERE family_id = $1 AND user_id IS NOT NULL AND is_dependent = FALSE AND (user_id = ANY($2::uuid[]) OR id = ANY($2::uuid[]))`,
      [familyId, uuids]
    );
    return result.rows.map((row) => row.user_id);
  }

  // ---------------------------------------------------------------------------
  // Thêm / sửa / xoá
  // ---------------------------------------------------------------------------

  /** Bảo đảm người dùng có hồ sơ cá nhân (chưa thuộc nhóm nào) để lưu dữ liệu sức khoẻ. */
  static async ensurePersonal(userId: string, fullName: string, db: Db = pool): Promise<FamilyMember> {
    const existing = await db.query('SELECT id FROM family_members WHERE user_id = $1 ORDER BY (family_id IS NULL) DESC LIMIT 1', [userId]);
    if (existing.rows[0]) return (await FamilyMember.findById(existing.rows[0].id, db))!;
    const created = await db.query(
      `INSERT INTO family_members (family_id, user_id, display_name, role, is_dependent, relationship)
       VALUES (NULL, $1, $2, 'member', FALSE, 'Bản thân') RETURNING id`,
      [userId, fullName || 'Bản thân']
    );
    return (await FamilyMember.findById(created.rows[0].id, db))!;
  }

  /**
   * Đưa người dùng vào nhóm. Nếu có hồ sơ cá nhân chưa gắn nhóm nào thì dùng lại để giữ nguyên dữ liệu sức khoẻ;
   * nếu đã thuộc nhóm khác thì tạo thêm hồ sơ thành viên cho nhóm mới (đồng bộ ngày sinh từ tài khoản).
   */
  static async joinFamily(
    db: Db = pool,
    input: { familyId: string; userId: string; displayName: string; relationship: string; role: FamilyRole }
  ): Promise<FamilyMember> {
    const personal = await db.query(
      `SELECT id FROM family_members
       WHERE user_id = $1 AND (family_id IS NULL OR family_id NOT IN (SELECT id FROM families))
       ORDER BY (family_id IS NULL) DESC LIMIT 1`,
      [input.userId]
    );
    const params = [input.familyId, input.displayName, input.role, input.relationship];
    const result = personal.rows[0]
      ? await db.query(
          `UPDATE family_members SET family_id = $1, display_name = $2, role = $3, relationship = $4, joined_at = NOW()
           WHERE id = $5 RETURNING id`,
          [...params, personal.rows[0].id]
        )
      : await db.query(
          `INSERT INTO family_members (family_id, display_name, role, relationship, user_id, is_dependent, date_of_birth, joined_at)
           VALUES ($1, $2, $3, $4, $5, FALSE, (SELECT date_of_birth FROM users WHERE id = $5), NOW()) RETURNING id`,
          [...params, input.userId]
        );
    return (await FamilyMember.findById(result.rows[0].id, db))!;
  }

  /** Tạo hồ sơ người phụ thuộc (trẻ nhỏ, người cao tuổi... không có tài khoản riêng). */
  static async createDependent(input: DependentInput): Promise<FamilyMember> {
    const result = await pool.query(
      `INSERT INTO family_members (family_id, user_id, display_name, role, is_dependent, managed_by, manager_ids, relationship, date_of_birth)
       VALUES ($1, NULL, $2, 'member', TRUE, $3, $4::uuid[], $5, $6) RETURNING id`,
      [
        input.familyId,
        input.displayName,
        input.managerIds[0] || null,
        input.managerIds,
        input.relationship || 'Người phụ thuộc',
        input.dateOfBirth || null,
      ]
    );
    return (await FamilyMember.findById(result.rows[0].id))!;
  }

  /** Tạo hồ sơ thành viên gắn với một tài khoản vừa tạo. */
  static async createForUser(
    db: Db,
    input: { familyId: string; userId: string; displayName: string; relationship?: string | null; dateOfBirth?: DateString | null }
  ): Promise<FamilyMember> {
    const result = await db.query(
      `INSERT INTO family_members (family_id, user_id, display_name, role, is_dependent, relationship, date_of_birth)
       VALUES ($1, $2, $3, 'member', FALSE, $4, $5) RETURNING id`,
      [input.familyId, input.userId, input.displayName, input.relationship || 'Thành viên', input.dateOfBirth || null]
    );
    return (await FamilyMember.findById(result.rows[0].id, db))!;
  }

  /** Cập nhật tên, quan hệ và (nếu gửi lên) ngày sinh. */
  static async updateProfile(
    id: string,
    input: { displayName: string; relationship?: string | null; dateOfBirth?: DateString | null }
  ): Promise<FamilyMember | null> {
    // Không gửi quan hệ (VD chỉ xác nhận ngày sinh ở Sổ tiêm chủng) thì giữ nguyên quan hệ cũ
    const relationship =
      input.relationship === undefined ? null : String(input.relationship || '').trim() || 'Thành viên';
    const result = await pool.query(
      'UPDATE family_members SET display_name = $1, relationship = COALESCE($2, relationship) WHERE id = $3 RETURNING id',
      [input.displayName, relationship, id]
    );
    if (!result.rows[0]) return null;
    if (input.dateOfBirth !== undefined) await FamilyMember.setDateOfBirth(id, input.dateOfBirth);
    return FamilyMember.findById(id);
  }

  /** Đổi ngày sinh của hồ sơ, đồng bộ sang tài khoản đăng nhập (nếu có). */
  static async setDateOfBirth(id: string, dateOfBirth: DateString | null): Promise<void> {
    const result = await pool.query('UPDATE family_members SET date_of_birth = $1 WHERE id = $2 RETURNING user_id', [dateOfBirth, id]);
    const userId = result.rows[0]?.user_id;
    if (userId) await pool.query('UPDATE users SET date_of_birth = $1 WHERE id = $2', [dateOfBirth, userId]);
  }

  static async setRole(id: string, role: FamilyRole, relationship?: string): Promise<void> {
    await pool.query('UPDATE family_members SET role = $1, relationship = COALESCE($2, relationship) WHERE id = $3', [
      role,
      relationship || null,
      id,
    ]);
  }

  static async setManagers(id: string, managerIds: string[]): Promise<void> {
    await pool.query('UPDATE family_members SET managed_by = $1, manager_ids = $2::uuid[] WHERE id = $3', [
      managerIds[0] || null,
      managerIds,
      id,
    ]);
  }

  /** Chuyển các hồ sơ phụ thuộc do một người quản lý sang người khác. */
  static async reassignDependents(familyId: string, from: string[], toUserId: string): Promise<void> {
    await pool.query(
      `UPDATE family_members SET managed_by = $1 WHERE family_id = $2 AND is_dependent = TRUE AND managed_by = ANY($3::uuid[])`,
      [toUserId, familyId, from]
    );
  }

  /** Tách khỏi nhóm nhưng giữ nguyên dữ liệu sức khoẻ (family_id = NULL). */
  static async detach(id: string): Promise<void> {
    await pool.query(`UPDATE family_members SET family_id = NULL, role = 'member', relationship = 'Bản thân' WHERE id = $1`, [id]);
  }

  static async delete(id: string): Promise<void> {
    await pool.query('DELETE FROM family_members WHERE id = $1', [id]);
  }

  /** Gắn tài khoản mới cho hồ sơ phụ thuộc: hồ sơ trở thành thành viên độc lập, lịch sử sức khoẻ giữ nguyên. */
  static async linkAccount(db: Db, id: string, userId: string): Promise<FamilyMember> {
    await db.query(
      `UPDATE family_members SET user_id = $1, is_dependent = FALSE, role = 'member', managed_by = NULL, manager_ids = '{}'::uuid[]
       WHERE id = $2`,
      [userId, id]
    );
    return (await FamilyMember.findById(id, db))!;
  }

  // ---------------------------------------------------------------------------
  // Phân quyền
  // ---------------------------------------------------------------------------

  /** Vai trò của người dùng trong một nhóm (người tạo nhóm luôn có quyền Trưởng nhóm). */
  static async requester(
    familyId: string,
    userId: string | undefined
  ): Promise<{ member: FamilyMember | null; isOwner: boolean; isDeputy: boolean }> {
    const member = await FamilyMember.findInFamily(familyId, userId);
    const family = familyId ? await Family.findById(familyId) : null;
    const isOwner = member?.getRole() === 'owner' || Boolean(family?.isCreatedBy(userId));
    return { member, isOwner, isDeputy: member?.getRole() === 'deputy' };
  }

  /**
   * Người dùng có được thêm/sửa/xoá dữ liệu của hồ sơ này không:
   * - hồ sơ của chính mình: được;
   * - Trưởng nhóm: mọi hồ sơ trong nhóm;
   * - Phó nhóm: thành viên thường và người phụ thuộc;
   * - Thành viên: chỉ người phụ thuộc mình được giao quản lý.
   */
  static async checkOperationPermission(userId: string, familyMemberId: string): Promise<PermissionResult> {
    if (!userId || !familyMemberId) {
      return { allowed: false, reason: 'Thiếu thông tin người dùng hoặc thành viên gia đình.' };
    }
    try {
      const target = await FamilyMember.findByIdOrUser(familyMemberId);
      if (!target) return { allowed: false, reason: 'Không tìm thấy hồ sơ thành viên gia đình.' };
      if (target.getUserId() === userId) return { allowed: true };
      if (!target.getFamilyId()) return { allowed: false, reason: 'Bạn không có quyền thao tác trên hồ sơ của người khác.' };

      const caller = await FamilyMember.findInFamily(target.getFamilyId()!, userId);
      if (!caller) return { allowed: false, reason: 'Bạn không thuộc nhóm gia đình của thành viên này.' };

      if (caller.role === 'owner') return { allowed: true };
      if (caller.role === 'deputy') {
        return target.isDependent || target.role === 'member'
          ? { allowed: true }
          : { allowed: false, reason: 'Phó nhóm không có quyền chỉnh sửa hồ sơ của Trưởng nhóm hoặc Phó nhóm khác.' };
      }
      if (target.isDependent) {
        return target.isManagedBy(userId, caller.id)
          ? { allowed: true }
          : { allowed: false, reason: 'Bạn không phải là người quản lý được chỉ định cho thành viên phụ thuộc này.' };
      }
      return { allowed: false, reason: 'Với vai trò Thành viên, bạn chỉ có quyền xem thông tin của thành viên khác.' };
    } catch {
      return { allowed: false, reason: 'Lỗi xác thực quyền thao tác thành viên.' };
    }
  }
}
