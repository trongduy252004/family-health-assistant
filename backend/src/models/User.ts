import bcrypt from 'bcrypt';
import { pool } from '../config/db';
import { DateString, Db, DbRow, toDateString, toNumber } from './base';
import type { AIConversation } from './AIConversation';
import type { Family } from './Family';
import type { FamilyMember } from './FamilyMember';
import type { MedicalRecord } from './MedicalRecord';
import type { Reminder } from './Reminder';
import type { TreatmentRoadmap } from './TreatmentRoadmap';
import type { VitalSign } from './VitalSign';

const SALT_ROUNDS = 10;
const OTP_LIFETIME_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
export const ACCOUNT_RESTORE_DAYS = 30;

export type Gender = 'male' | 'female' | 'other' | string;

/** Tài khoản đăng nhập đã tách thành email hoặc số điện thoại. */
export type AccountIdentity = { email: string | null; phone: string | null };

export type NewUserInput = {
  fullName: string;
  email: string | null;
  phone: string | null;
  password?: string;
  passwordHash?: string;
  dateOfBirth?: DateString | null;
};

export type UserProfileInput = {
  fullName?: string;
  dateOfBirth?: DateString;
  gender?: Gender;
  bloodType?: string;
  height?: number;
  weight?: number;
  allergies?: string;
  underlyingConditions?: string;
  emergencyPhone?: string;
  emergencyContactName?: string;
};

/** Đăng ký đang chờ nhập mã OTP (chưa thành tài khoản). */
export type PendingRegistration = {
  fullName: string;
  email: string;
  phone: string | null;
  passwordHash: string;
  otpCode: string;
  otpExpiresAt: Date;
};

const generateOtpCode = (): string => Math.floor(100000 + Math.random() * 900000).toString();

/** Người dùng có tài khoản đăng nhập. */
export class User {
  private id: string;
  private fullName: string;
  private email: string | null;
  private phone: string | null;
  private passwordHash: string;
  private dateOfBirth: DateString | null;
  private gender: Gender | null;
  private bloodType: string | null;
  private height: number | null;
  private weight: number | null;
  private allergies: string | null;
  private underlyingConditions: string | null;
  private emergencyPhone: string | null;
  private emergencyContactName: string | null;
  private avatarUrl: string | null;
  private otpCode: string | null;
  private otpExpiresAt: Date | null;
  private isVerified: boolean;
  private isDeleted: boolean;
  private deletedAt: Date | null;
  private createdAt: Date | null;
  private updatedAt: Date | null;
  private familyMember: FamilyMember | null;
  private createdFamilies: Family[];
  private managedMembers: FamilyMember[];
  private aiConversations: AIConversation[];
  private recordedMedicalRecords: MedicalRecord[];
  private recordedVitalSigns: VitalSign[];
  private createdReminders: Reminder[];
  private createdRoadmaps: TreatmentRoadmap[];

  constructor(row: DbRow) {
    this.id = row.id;
    this.fullName = row.full_name;
    this.email = row.email ?? null;
    this.phone = row.phone ?? null;
    this.passwordHash = row.password_hash ?? '';
    this.dateOfBirth = toDateString(row.date_of_birth);
    this.gender = row.gender ?? null;
    this.bloodType = row.blood_type ?? null;
    this.height = toNumber(row.height);
    this.weight = toNumber(row.weight);
    this.allergies = row.allergies ?? null;
    this.underlyingConditions = row.underlying_conditions ?? null;
    this.emergencyPhone = row.emergency_phone ?? null;
    this.emergencyContactName = row.emergency_contact_name ?? null;
    this.avatarUrl = row.avatar_url ?? null;
    this.otpCode = row.otp_code ?? null;
    this.otpExpiresAt = row.otp_expires_at ? new Date(row.otp_expires_at) : null;
    this.isVerified = Boolean(row.is_verified);
    this.isDeleted = Boolean(row.is_deleted);
    this.deletedAt = row.deleted_at ? new Date(row.deleted_at) : null;
    this.createdAt = row.created_at ?? null;
    this.updatedAt = row.updated_at ?? null;
    this.familyMember = row.family_member ?? null;
    this.createdFamilies = row.created_families ?? [];
    this.managedMembers = row.managed_members ?? [];
    this.aiConversations = row.ai_conversations ?? [];
    this.recordedMedicalRecords = row.recorded_medical_records ?? [];
    this.recordedVitalSigns = row.recorded_vital_signs ?? [];
    this.createdReminders = row.created_reminders ?? [];
    this.createdRoadmaps = row.created_roadmaps ?? [];
  }

  getId(): string {
    return this.id;
  }

  getFullName(): string {
    return this.fullName;
  }

  getEmail(): string | null {
    return this.email;
  }

  getAccount(): string {
    return this.email || this.phone || '';
  }

  getIsVerified(): boolean {
    return this.isVerified;
  }

  getIsDeleted(): boolean {
    return this.isDeleted;
  }

  /** Thông tin y tế khẩn cấp hiển thị trên thẻ SOS. */
  getMedicalId() {
    return {
      fullName: this.fullName,
      phone: this.phone,
      bloodType: this.bloodType,
      allergies: this.allergies,
      underlyingConditions: this.underlyingConditions,
      emergencyPhone: this.emergencyPhone,
      emergencyContactName: this.emergencyContactName,
    };
  }

  getFamilyMember(): FamilyMember | null {
    return this.familyMember;
  }

  setFamilyMember(member: FamilyMember | null): void {
    this.familyMember = member;
  }

  getCreatedFamilies(): Family[] {
    return this.createdFamilies;
  }

  setCreatedFamilies(families: Family[]): void {
    this.createdFamilies = families;
  }

  getManagedMembers(): FamilyMember[] {
    return this.managedMembers;
  }

  setManagedMembers(members: FamilyMember[]): void {
    this.managedMembers = members;
  }

  getAiConversations(): AIConversation[] {
    return this.aiConversations;
  }

  setAiConversations(conversations: AIConversation[]): void {
    this.aiConversations = conversations;
  }

  getRecordedMedicalRecords(): MedicalRecord[] {
    return this.recordedMedicalRecords;
  }

  getRecordedVitalSigns(): VitalSign[] {
    return this.recordedVitalSigns;
  }

  getCreatedReminders(): Reminder[] {
    return this.createdReminders;
  }

  getCreatedRoadmaps(): TreatmentRoadmap[] {
    return this.createdRoadmaps;
  }

  /** Dữ liệu gửi cho ứng dụng: không bao giờ kèm mật khẩu băm, mã OTP và các liên kết chưa nạp. */
  toJSON() {
    const {
      passwordHash,
      otpCode,
      otpExpiresAt,
      familyMember,
      createdFamilies,
      managedMembers,
      aiConversations,
      recordedMedicalRecords,
      recordedVitalSigns,
      createdReminders,
      createdRoadmaps,
      ...profile
    } = this;
    return profile;
  }

  checkPassword(password: string): Promise<boolean> {
    return bcrypt.compare(password, this.passwordHash);
  }

  isOtpValid(code: string): boolean {
    return Boolean(this.otpCode) && this.otpCode === String(code).trim() && (!this.otpExpiresAt || this.otpExpiresAt.getTime() >= Date.now());
  }

  /** Số giây còn phải chờ trước khi được gửi lại OTP (0 = được gửi ngay). */
  otpCooldownSeconds(): number {
    if (!this.otpExpiresAt) return 0;
    const sentAgoMs = OTP_LIFETIME_MS - (this.otpExpiresAt.getTime() - Date.now());
    return Math.max(0, Math.ceil((OTP_RESEND_COOLDOWN_MS - sentAgoMs) / 1000));
  }

  /** Số ngày đã trôi qua kể từ khi tài khoản bị yêu cầu xoá. */
  daysSinceDeleted(): number {
    const deletedTime = this.deletedAt ? this.deletedAt.getTime() : Date.now();
    return (Date.now() - deletedTime) / (1000 * 60 * 60 * 24);
  }

  /** Tạo mã OTP mới (hiệu lực 10 phút), lưu vào tài khoản và trả về mã. */
  async issueOtp(): Promise<string> {
    const otpCode = generateOtpCode();
    this.otpCode = otpCode;
    this.otpExpiresAt = new Date(Date.now() + OTP_LIFETIME_MS);
    await pool.query('UPDATE users SET otp_code = $1, otp_expires_at = $2 WHERE id = $3', [otpCode, this.otpExpiresAt, this.id]);
    return otpCode;
  }

  // ---------------------------------------------------------------------------
  // Truy vấn
  // ---------------------------------------------------------------------------

  static async findById(id: string): Promise<User | null> {
    const result = await pool.query('SELECT * FROM users WHERE id = $1', [id]);
    return result.rows[0] ? new User(result.rows[0]) : null;
  }

  /** Tìm theo email (không phân biệt hoa thường) hoặc số điện thoại. */
  static async findByAccount(account: string, onlyDeleted = false): Promise<User | null> {
    const result = await pool.query(
      `SELECT * FROM users WHERE (LOWER(email) = LOWER($1) OR phone = $1) ${onlyDeleted ? 'AND is_deleted = TRUE' : ''} LIMIT 1`,
      [String(account).trim()]
    );
    return result.rows[0] ? new User(result.rows[0]) : null;
  }

  /** Tách chuỗi tài khoản thành email hoặc số điện thoại; null nếu không hợp lệ. */
  static parseAccount(account: string): AccountIdentity | null {
    const trimmed = String(account || '').trim();
    const phoneCandidate = trimmed.replace(/[\s.-]/g, '');
    if (/^\+?[0-9]{8,15}$/.test(phoneCandidate)) return { email: null, phone: phoneCandidate };
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
    const isUsername = /^[a-zA-Z0-9._-]{3,50}$/.test(trimmed);
    return isEmail || isUsername ? { email: trimmed.toLowerCase(), phone: null } : null;
  }

  static async isAccountTaken({ email, phone }: AccountIdentity): Promise<boolean> {
    const result = await pool.query(
      `SELECT 1 FROM users WHERE (email IS NOT NULL AND LOWER(email) = LOWER($1)) OR ($2::text IS NOT NULL AND phone = $2) LIMIT 1`,
      [email, phone]
    );
    return result.rows.length > 0;
  }

  /** Các tài khoản đang dùng email/số điện thoại này. */
  static async findByIdentity({ email, phone }: AccountIdentity): Promise<User[]> {
    const result = await pool.query(
      `SELECT * FROM users WHERE (email IS NOT NULL AND LOWER(email) = LOWER($1)) OR ($2::text IS NOT NULL AND phone = $2)`,
      [email, phone]
    );
    return result.rows.map((row) => new User(row));
  }

  static hashPassword(password: string): Promise<string> {
    return bcrypt.hash(String(password), SALT_ROUNDS);
  }

  /** Tạo tài khoản đã xác thực. */
  static async create(input: NewUserInput, db: Db = pool): Promise<User> {
    const passwordHash = input.passwordHash || (await User.hashPassword(input.password || ''));
    const result = await db.query(
      `INSERT INTO users (full_name, email, phone, password_hash, date_of_birth, is_verified)
       VALUES ($1, $2, $3, $4, $5, TRUE) RETURNING *`,
      [input.fullName, input.email, input.phone, passwordHash, input.dateOfBirth || null]
    );
    return new User(result.rows[0]);
  }

  static async updateProfile(id: string, input: UserProfileInput): Promise<User | null> {
    const optionalText = (value: string | undefined) => (value === undefined ? null : String(value).trim());
    const result = await pool.query(
      `UPDATE users
       SET full_name = COALESCE($1, full_name),
           date_of_birth = COALESCE($2, date_of_birth),
           gender = COALESCE($3, gender),
           blood_type = COALESCE($4, blood_type),
           height = COALESCE($5, height),
           weight = COALESCE($6, weight),
           allergies = COALESCE($7, allergies),
           underlying_conditions = COALESCE($8, underlying_conditions),
           emergency_phone = COALESCE($9, emergency_phone),
           emergency_contact_name = COALESCE($10, emergency_contact_name),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $11 RETURNING *`,
      [
        input.fullName || null,
        input.dateOfBirth || null,
        input.gender || null,
        input.bloodType || null,
        input.height || null,
        input.weight || null,
        input.allergies === undefined ? null : String(input.allergies),
        input.underlyingConditions === undefined ? null : String(input.underlyingConditions),
        optionalText(input.emergencyPhone),
        optionalText(input.emergencyContactName),
        id,
      ]
    );
    if (!result.rows[0]) return null;
    if (input.dateOfBirth) {
      await pool.query('UPDATE family_members SET date_of_birth = $1 WHERE user_id = $2', [input.dateOfBirth, id]);
    }
    return new User(result.rows[0]);
  }

  static async setAvatar(id: string, avatarUrl: string | null): Promise<void> {
    await pool.query('UPDATE users SET avatar_url = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [avatarUrl, id]);
  }

  /** Đổi mật khẩu và xoá mã OTP đang dùng. */
  static async setPassword(id: string, newPassword: string): Promise<void> {
    const passwordHash = await User.hashPassword(newPassword);
    await pool.query(
      'UPDATE users SET password_hash = $1, otp_code = NULL, otp_expires_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
      [passwordHash, id]
    );
  }

  static async markVerified(id: string): Promise<void> {
    await pool.query('UPDATE users SET is_verified = TRUE, otp_code = NULL, otp_expires_at = NULL WHERE id = $1', [id]);
  }

  /** Xoá mềm: chờ 30 ngày trước khi xoá hẳn. */
  static async softDelete(id: string): Promise<void> {
    await pool.query('UPDATE users SET is_deleted = TRUE, deleted_at = NOW(), otp_code = NULL, otp_expires_at = NULL WHERE id = $1', [id]);
  }

  static async restore(id: string): Promise<void> {
    await pool.query('UPDATE users SET is_deleted = FALSE, deleted_at = NULL, otp_code = NULL, otp_expires_at = NULL WHERE id = $1', [id]);
  }

  static async delete(id: string): Promise<void> {
    await pool.query('DELETE FROM users WHERE id = $1', [id]);
  }

  // ---------------------------------------------------------------------------
  // Đăng ký chờ xác thực OTP (bảng pending_registrations)
  // ---------------------------------------------------------------------------

  static async savePendingRegistration(input: Omit<PendingRegistration, 'otpCode' | 'otpExpiresAt'>): Promise<string> {
    const otpCode = generateOtpCode();
    await pool.query(
      `INSERT INTO pending_registrations (email, full_name, phone, password_hash, otp_code, otp_expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (email) DO UPDATE
       SET full_name = EXCLUDED.full_name, phone = EXCLUDED.phone, password_hash = EXCLUDED.password_hash,
           otp_code = EXCLUDED.otp_code, otp_expires_at = EXCLUDED.otp_expires_at, created_at = CURRENT_TIMESTAMP`,
      [input.email, input.fullName, input.phone, input.passwordHash, otpCode, new Date(Date.now() + OTP_LIFETIME_MS)]
    );
    return otpCode;
  }

  static async findPendingRegistration(email: string): Promise<PendingRegistration | null> {
    const result = await pool.query('SELECT * FROM pending_registrations WHERE LOWER(email) = LOWER($1) LIMIT 1', [email]);
    const row = result.rows[0];
    if (!row) return null;
    return {
      fullName: row.full_name,
      email: row.email,
      phone: row.phone,
      passwordHash: row.password_hash,
      otpCode: String(row.otp_code).trim(),
      otpExpiresAt: new Date(row.otp_expires_at),
    };
  }

  static async renewPendingOtp(email: string): Promise<string> {
    const otpCode = generateOtpCode();
    await pool.query('UPDATE pending_registrations SET otp_code = $1, otp_expires_at = $2 WHERE LOWER(email) = LOWER($3)', [
      otpCode,
      new Date(Date.now() + OTP_LIFETIME_MS),
      email,
    ]);
    return otpCode;
  }

  static async deletePendingRegistration(email: string): Promise<void> {
    await pool.query('DELETE FROM pending_registrations WHERE LOWER(email) = LOWER($1)', [email]);
  }
}
