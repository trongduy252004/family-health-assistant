import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { pool } from '../config/db';

export interface AuthRequest extends Request {
  user?: {
    userId: string;
    email?: string;
  };
}

export const authenticateToken = (req: AuthRequest, res: Response, next: NextFunction): void => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Định dạng: Bearer <TOKEN>

  if (!token) {
    res.status(401).json({ message: 'Không tìm thấy mã xác thực truy cập.' });
    return;
  }

  try {
    const secret = process.env.JWT_SECRET || 'family_health_secret_key_2026_jwt';
    const decoded = jwt.verify(token, secret) as { userId: string; email?: string };
    req.user = decoded;
    next();
  } catch (error) {
    res.status(403).json({ message: 'Mã xác thực không hợp lệ hoặc đã hết hạn.' });
  }
};

export const requireAdmin = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const result = await pool.query('SELECT is_admin FROM users WHERE id = $1', [req.user?.userId]);
    if (!result.rows[0]?.is_admin) {
      res.status(403).json({ message: 'Chỉ quản trị viên mới được phép quản lý danh mục bệnh.' });
      return;
    }
    next();
  } catch {
    res.status(500).json({ message: 'Không thể xác minh quyền quản trị.' });
  }
};
