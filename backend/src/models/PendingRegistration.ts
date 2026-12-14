import { pool } from '../config/db';
import { DbRow } from './base';
import { generateOtpCode, OTP_LIFETIME_MS } from './User';

/** Đăng ký đang chờ nhập mã OTP, chưa thành tài khoản (bảng pending_registrations). */
export class PendingRegistration {
  protected email: string; // email (khoá chính)
  protected fullName: string;
  protected phone: string | null;
  protected passwordHash: string;
  protected otpCode: string;
  protected otpExpiresAt: Date;
  protected createdAt: Date | null;

  constructor();
  constructor(
    email: string,
    fullName: string,
    phone: string | null,
    passwordHash: string,
    otpCode: string,
    otpExpiresAt: Date,
    createdAt: Date | null
  );
  constructor(
    email = '',
    fullName = '',
    phone: string | null = null,
    passwordHash = '',
    otpCode = '',
    otpExpiresAt: Date = new Date(0),
    createdAt: Date | null = null
  ) {
    this.email = email;
    this.fullName = fullName;
    this.phone = phone;
    this.passwordHash = passwordHash;
    this.otpCode = otpCode;
    this.otpExpiresAt = otpExpiresAt;
    this.createdAt = createdAt;
  }

  /** Ánh xạ một dòng của bảng pending_registrations thành đối tượng. */
  static fromRow(row: DbRow): PendingRegistration {
    return new PendingRegistration(
      row.email,
      row.full_name,
      row.phone,
      row.password_hash,
      String(row.otp_code).trim(),
      new Date(row.otp_expires_at),
      row.created_at ?? null
    );
  }

  getEmail(): string {
    return this.email;
  }

  getFullName(): string {
    return this.fullName;
  }

  getPhone(): string | null {
    return this.phone;
  }

  getPasswordHash(): string {
    return this.passwordHash;
  }

  getOtpCode(): string {
    return this.otpCode;
  }

  getOtpExpiresAt(): Date {
    return this.otpExpiresAt;
  }

  /** Lưu (hoặc ghi đè) đăng ký chờ xác thực, trả về mã OTP vừa sinh. */
  static async save(input: { email: string; fullName: string; phone: string | null; passwordHash: string }): Promise<string> {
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

  static async findByEmail(email: string): Promise<PendingRegistration | null> {
    const result = await pool.query('SELECT * FROM pending_registrations WHERE LOWER(email) = LOWER($1) LIMIT 1', [email]);
    return result.rows[0] ? PendingRegistration.fromRow(result.rows[0]) : null;
  }

  /** Sinh mã OTP mới cho đăng ký đang chờ. */
  static async renewOtp(email: string): Promise<string> {
    const otpCode = generateOtpCode();
    await pool.query('UPDATE pending_registrations SET otp_code = $1, otp_expires_at = $2 WHERE LOWER(email) = LOWER($3)', [
      otpCode,
      new Date(Date.now() + OTP_LIFETIME_MS),
      email,
    ]);
    return otpCode;
  }

  static async deleteByEmail(email: string): Promise<void> {
    await pool.query('DELETE FROM pending_registrations WHERE LOWER(email) = LOWER($1)', [email]);
  }
}
