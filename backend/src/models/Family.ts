import crypto from 'crypto';
import { pool } from '../config/db';
import { Db, DbRow } from './base';
import { User } from './User';

/** Nhóm gia đình (bảng families). */
export class Family {
  protected id: string; // id UUID (khoá chính, tự sinh)
  protected name: string;
  protected inviteCode: string;
  protected creator: User | null; // created_by → users.id (người tạo nhóm)
  protected createdAt: Date | null;

  constructor();
  constructor(name: string, inviteCode: string, creator: User | null, createdAt: Date | null);
  constructor(name = '', inviteCode = '', creator: User | null = null, createdAt: Date | null = null) {
    this.id = '';
    this.name = name;
    this.inviteCode = inviteCode;
    this.creator = creator;
    this.createdAt = createdAt;
  }

  /** Ánh xạ một dòng của bảng families thành đối tượng; khoá ngoại created_by thành đối tượng User. */
  static fromRow(row: DbRow): Family {
    const family = new Family(row.name, row.invite_code, row.created_by ? User.fromRow({ id: row.created_by }) : null, row.created_at ?? null);
    family.id = row.id;
    return family;
  }

  getId(): string {
    return this.id;
  }

  getName(): string {
    return this.name;
  }

  getInviteCode(): string {
    return this.inviteCode;
  }

  getCreator(): User | null {
    return this.creator;
  }

  toJSON() {
    return {
      id: this.id,
      name: this.name,
      inviteCode: this.inviteCode,
      createdBy: this.creator?.getId() ?? null,
      createdAt: this.createdAt,
    };
  }

  isCreatedBy(userId: string | undefined): boolean {
    return Boolean(userId) && this.creator?.getId() === userId;
  }

  /** Nội dung mã QR mời vào nhóm. */
  getQrPayload(): string {
    return JSON.stringify({ type: 'FAMILY_INVITE', familyId: this.id, familyName: this.name, inviteCode: this.inviteCode });
  }

  /** Lấy mã mời từ chuỗi người dùng nhập hoặc từ nội dung JSON của mã QR. */
  static normalizeInviteCode(raw: string): string {
    const text = String(raw || '').trim();
    if (text.startsWith('{') && text.endsWith('}')) {
      try {
        const parsed = JSON.parse(text);
        if (parsed.inviteCode) return String(parsed.inviteCode).trim().toUpperCase();
      } catch {
        // không phải JSON hợp lệ: dùng nguyên chuỗi
      }
    }
    return text.toUpperCase();
  }

  static async create(name: string, createdBy: string, db: Db = pool): Promise<Family> {
    const inviteCode = crypto.randomBytes(3).toString('hex').toUpperCase();
    const result = await db.query('INSERT INTO families (name, invite_code, created_by) VALUES ($1, $2, $3) RETURNING *', [
      name,
      inviteCode,
      createdBy,
    ]);
    return Family.fromRow(result.rows[0]);
  }

  static async findById(id: string): Promise<Family | null> {
    const result = await pool.query('SELECT * FROM families WHERE id = $1', [id]);
    return result.rows[0] ? Family.fromRow(result.rows[0]) : null;
  }

  static async findByInviteCode(inviteCode: string): Promise<Family | null> {
    const result = await pool.query('SELECT * FROM families WHERE UPPER(TRIM(invite_code)) = UPPER(TRIM($1))', [inviteCode]);
    return result.rows[0] ? Family.fromRow(result.rows[0]) : null;
  }

  static async setCreator(id: string, userId: string): Promise<void> {
    await pool.query('UPDATE families SET created_by = $1 WHERE id = $2', [userId, id]);
  }

  /**
   * Giải tán nhóm: mọi thành viên được tách ra trước (family_id = NULL) để
   * ON DELETE CASCADE không xoá dữ liệu sức khoẻ của họ, sau đó xoá nhóm.
   */
  static async dissolve(id: string): Promise<void> {
    await pool.query(
      `UPDATE family_members
       SET family_id = NULL, role = 'member',
           relationship = CASE WHEN is_dependent THEN relationship ELSE 'Bản thân' END
       WHERE family_id = $1`,
      [id]
    );
    await pool.query('DELETE FROM families WHERE id = $1', [id]);
  }
}
