import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../config/jwt';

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
    const decoded = jwt.verify(token, getJwtSecret()) as { userId: string; email?: string };
    req.user = decoded;
    next();
  } catch (error) {
    res.status(403).json({ message: 'Mã xác thực không hợp lệ hoặc đã hết hạn.' });
  }
};

