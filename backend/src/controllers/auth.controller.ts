import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { pool } from '../config/db';
import { AuthRequest } from '../middlewares/auth.middleware';

const SALT_ROUNDS = 10;
const JWT_SECRET = process.env.JWT_SECRET || 'family_health_secret_key_2026_jwt';

export const register = async (req: Request, res: Response): Promise<void> => {
  const { fullName, email, phone, password } = req.body;

  if (!fullName || (!email && !phone) || !password) {
    res.status(400).json({ message: 'Vui lòng cung cấp đầy đủ thông tin: họ tên, email/số điện thoại và mật khẩu.' });
    return;
  }

  try {
    // Kiểm tra tài khoản đã tồn tại
    const existingUser = await pool.query(
      'SELECT id FROM users WHERE (email IS NOT NULL AND email = $1) OR (phone IS NOT NULL AND phone = $2)',
      [email || null, phone || null]
    );

    if (existingUser.rows.length > 0) {
      res.status(409).json({ message: 'Email hoặc số điện thoại này đã được đăng ký trên hệ thống.' });
      return;
    }

    // Băm mật khẩu và lưu người dùng mới
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const result = await pool.query(
      `INSERT INTO users (full_name, email, phone, password_hash)
       VALUES ($1, $2, $3, $4)
       RETURNING id, full_name, email, phone, created_at`,
      [fullName, email || null, phone || null, passwordHash]
    );

    const newUser = result.rows[0];
    const token = jwt.sign({ userId: newUser.id, email: newUser.email }, JWT_SECRET, { expiresIn: '7d' });

    res.status(201).json({
      message: 'Đăng ký tài khoản thành công.',
      token,
      user: newUser,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ khi đăng ký tài khoản.', error: (error as Error).message });
  }
};
// Thêm 2 hàm này vào cuối file backend/src/controllers/auth.controller.ts

export const updateProfile = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  const {
    fullName,
    dateOfBirth,
    gender,
    bloodType,
    height,
    weight,
    allergies,
    underlyingConditions,
  } = req.body;

  try {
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
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $9
       RETURNING id, full_name, email, phone, date_of_birth, gender, blood_type, height, weight, allergies, underlying_conditions, updated_at`,
      [
        fullName || null,
        dateOfBirth || null,
        gender || null,
        bloodType || null,
        height || null,
        weight || null,
        allergies || null,
        underlyingConditions || null,
        userId,
      ]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ message: 'Không tìm thấy người dùng để cập nhật.' });
      return;
    }

    res.status(200).json({
      message: 'Cập nhật thông tin cá nhân thành công.',
      user: result.rows[0],
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ khi cập nhật hồ sơ.', error: (error as Error).message });
  }
};

export const changePassword = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    res.status(400).json({ message: 'Vui lòng cung cấp mật khẩu hiện tại và mật khẩu mới.' });
    return;
  }

  // Kiểm tra độ phức tạp tối thiểu: ít nhất 8 ký tự
  if (newPassword.length < 8) {
    res.status(400).json({ message: 'Mật khẩu mới phải chứa ít nhất 8 ký tự.' });
    return;
  }

  try {
    const userRes = await pool.query('SELECT password_hash FROM users WHERE id = $1', [userId]);

    if (userRes.rows.length === 0) {
      res.status(404).json({ message: 'Không tìm thấy tài khoản người dùng.' });
      return;
    }

    const isMatch = await bcrypt.compare(currentPassword, userRes.rows[0].password_hash);
    if (!isMatch) {
      res.status(400).json({ message: 'Mật khẩu hiện tại không chính xác.' });
      return;
    }

    const newHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
    await pool.query('UPDATE users SET password_hash = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [
      newHash,
      userId,
    ]);

    res.status(200).json({ message: 'Đổi mật khẩu thành công.' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ khi đổi mật khẩu.', error: (error as Error).message });
  }
};
export const login = async (req: Request, res: Response): Promise<void> => {
  const { account, password } = req.body; // account có thể là email hoặc số điện thoại

  if (!account || !password) {
    res.status(400).json({ message: 'Vui lòng nhập tài khoản (email/số điện thoại) và mật khẩu.' });
    return;
  }

  try {
    const result = await pool.query(
      'SELECT * FROM users WHERE email = $1 OR phone = $1',
      [account]
    );

    if (result.rows.length === 0) {
      res.status(401).json({ message: 'Tài khoản hoặc mật khẩu không chính xác.' });
      return;
    }

    const user = result.rows[0];
    const isMatch = await bcrypt.compare(password, user.password_hash);

    if (!isMatch) {
      res.status(401).json({ message: 'Tài khoản hoặc mật khẩu không chính xác.' });
      return;
    }

    const token = jwt.sign({ userId: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });

    // Loại trừ hash mật khẩu khỏi kết quả trả về
    const { password_hash, ...userProfile } = user;

    res.status(200).json({
      message: 'Đăng nhập thành công.',
      token,
      user: userProfile,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ khi đăng nhập.', error: (error as Error).message });
  }
};

export const getProfile = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.userId;
    const result = await pool.query(
      `SELECT id, full_name, email, phone, date_of_birth, gender, blood_type, height, weight, allergies, underlying_conditions, created_at 
       FROM users WHERE id = $1`,
      [userId]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ message: 'Không tìm thấy dữ liệu người dùng.' });
      return;
    }

    res.status(200).json({ user: result.rows[0] });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ khi lấy dữ liệu hồ sơ.', error: (error as Error).message });
  }
};