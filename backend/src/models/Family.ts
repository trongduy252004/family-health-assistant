import crypto from 'crypto';
import { pool } from '../config/db';
import { Db, DbRow } from './base';
import type { FamilyMember } from './FamilyMember';
import type { User } from './User';

/** Nhóm gia đình. */
export class Family {
  private id: string;
  private name: string;
  private inviteCode: string;
  private createdBy: string | null;
  private creator: User | null;
  private members: FamilyMember[];
  private createdAt: Date | null;

  constructor(row: DbRow) {
    this.id = row.id;
    this.name = row.name;
    this.inviteCode = row.invite_code;
    this.createdBy = row.created_by ?? null;
    this.creator = row.creator ?? null;
    this.members = row.members ?? [];
    this.createdAt = row.created_at ?? null;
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

  setCreator(creator: User | null): void {
    this.creator = creator;
  }

  getMembers(): FamilyMember[] {
    return this.members;
  }

  setMembers(members: FamilyMember[]): void {
    this.members = members;
  }

  toJSON() {
    const { creator, members, ...data } = this;
    return data;
  }

  isCreatedBy(userId: string | undefined): boolean {
    return Boolean(userId) && this.createdBy === userId;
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
    return new Family(result.rows[0]);
  }

  static async findById(id: string): Promise<Family | null> {
    const result = await pool.query('SELECT * FROM families WHERE id = $1', [id]);
    return result.rows[0] ? new Family(result.rows[0]) : null;
  }

  static async findByInviteCode(inviteCode: string): Promise<Family | null> {
    const result = await pool.query('SELECT * FROM families WHERE UPPER(TRIM(invite_code)) = UPPER(TRIM($1))', [inviteCode]);
    return result.rows[0] ? new Family(result.rows[0]) : null;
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
