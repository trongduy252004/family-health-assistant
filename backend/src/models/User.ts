import bcrypt from 'bcrypt';
import { pool } from '../config/db';
import { DateString, Db, DbRow, toDateString, toNumber } from './base';

const SALT_ROUNDS = 10;
export const OTP_LIFETIME_MS = 10 * 60 * 1000;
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

export const generateOtpCode = (): string => Math.floor(100000 + Math.random() * 900000).toString();

/**
 * Người dùng có tài khoản đăng nhập (bảng users).
 * Mỗi thuộc tính ứng với đúng một cột của bảng; phía "1" của các quan hệ 1 - n không giữ danh sách,
 * lớp ở phía "n" giữ tham chiếu tới User (VD Family.creator, FamilyMember.user).
 */
export class User {
  protected id: string; // id UUID (khoá chính, tự sinh)
  protected fullName: string;
  protected email: string | null;
  protected phone: string | null;
  protected passwordHash: string;
  protected dateOfBirth: DateString | null;
  protected gender: Gender | null;
  protected bloodType: string | null;
  protected height: number | null;
  protected weight: number | null;
  protected allergies: string | null;
  protected underlyingConditions: string | null;
  protected emergencyPhone: string | null;
  protected emergencyContactName: string | null;
  protected avatarUrl: string | null;
  protected otpCode: string | null;
  protected otpExpiresAt: Date | null;
  protected isVerified: boolean;
  protected isDeleted: boolean;
  protected deletedAt: Date | null;
  protected createdAt: Date | null;
  protected updatedAt: Date | null;

  constructor();
  constructor(
    fullName: string,
    email: string | null,
    phone: string | null,
    passwordHash: string,
    dateOfBirth: DateString | null,
    gender: Gender | null,
    bloodType: string | null,
    height: number | null,
    weight: number | null,
    allergies: string | null,
    underlyingConditions: string | null,
    emergencyPhone: string | null,
    emergencyContactName: string | null,
    avatarUrl: string | null,
    otpCode: string | null,
    otpExpiresAt: Date | null,
    isVerified: boolean,
    isDeleted: boolean,
    deletedAt: Date | null,
    createdAt: Date | null,
    updatedAt: Date | null
  );
  constructor(
    fullName = '',
    email: string | null = null,
    phone: string | null = null,
    passwordHash = '',
    dateOfBirth: DateString | null = null,
    gender: Gender | null = null,
    bloodType: string | null = null,
    height: number | null = null,
    weight: number | null = null,
    allergies: string | null = null,
    underlyingConditions: string | null = null,
    emergencyPhone: string | null = null,
    emergencyContactName: string | null = null,
    avatarUrl: string | null = null,
    otpCode: string | null = null,
    otpExpiresAt: Date | null = null,
    isVerified = false,
    isDeleted = false,
    deletedAt: Date | null = null,
    createdAt: Date | null = null,
    updatedAt: Date | null = null
  ) {
    this.id = '';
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

  /** Ánh xạ một dòng của bảng users (tên cột snake_case) thành đối tượng. */
  static fromRow(row: DbRow): User {
    const user = new User(
      row.full_name,
      row.email ?? null,
      row.phone ?? null,
      row.password_hash ?? '',
      toDateString(row.date_of_birth),
      row.gender ?? null,
      row.blood_type ?? null,
      toNumber(row.height),
      toNumber(row.weight),
      row.allergies ?? null,
      row.underlying_conditions ?? null,
      row.emergency_phone ?? null,
      row.emergency_contact_name ?? null,
      row.avatar_url ?? null,
      row.otp_code ?? null,
      row.otp_expires_at ? new Date(row.otp_expires_at) : null,
      Boolean(row.is_verified),
      Boolean(row.is_deleted),
      row.deleted_at ? new Date(row.deleted_at) : null,
      row.created_at ?? null,
      row.updated_at ?? null
    );
    user.id = row.id;
    return user;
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

  getAvatarUrl(): string | null {
    return this.avatarUrl;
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

  /** Dữ liệu gửi cho ứng dụng: không bao giờ kèm mật khẩu băm và mã OTP. */
  toJSON() {
    return {
      id: this.id,
      fullName: this.fullName,
      email: this.email,
      phone: this.phone,
      dateOfBirth: this.dateOfBirth,
      gender: this.gender,
      bloodType: this.bloodType,
      height: this.height,
      weight: this.weight,
      allergies: this.allergies,
      underlyingConditions: this.underlyingConditions,
      emergencyPhone: this.emergencyPhone,
      emergencyContactName: this.emergencyContactName,
      avatarUrl: this.avatarUrl,
      isVerified: this.isVerified,
      isDeleted: this.isDeleted,
      deletedAt: this.deletedAt,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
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
    return result.rows[0] ? User.fromRow(result.rows[0]) : null;
  }

  /** Tìm theo email (không phân biệt hoa thường) hoặc số điện thoại. */
  static async findByAccount(account: string, onlyDeleted = false): Promise<User | null> {
    const result = await pool.query(
      `SELECT * FROM users WHERE (LOWER(email) = LOWER($1) OR phone = $1) ${onlyDeleted ? 'AND is_deleted = TRUE' : ''} LIMIT 1`,
      [String(account).trim()]
    );
    return result.rows[0] ? User.fromRow(result.rows[0]) : null;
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
    return result.rows.map((row) => User.fromRow(row));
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
    return User.fromRow(result.rows[0]);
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
    return User.fromRow(result.rows[0]);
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
}
