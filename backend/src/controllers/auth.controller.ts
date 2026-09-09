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