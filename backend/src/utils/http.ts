import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware';
import { FamilyMember } from '../models/FamilyMember';

/** Trả lỗi 500 kèm thông báo tiếng Việt và ghi log để dò lỗi. */
export const serverError = (res: Response, message: string, error: unknown): void => {
  console.error(`❌ ${message}`, error);
  res.status(500).json({ message, error: (error as Error).message });
};

/**
 * Kiểm tra người dùng có được thêm/sửa/xoá dữ liệu của hồ sơ thành viên này không.
 * Trả về false (và đã trả lỗi 403) nếu không được phép.
 */
export const ensureMemberPermission = async (
  req: AuthRequest,
  res: Response,
  familyMemberId: string,
  deniedMessage: string
): Promise<boolean> => {
  const permission = await FamilyMember.checkOperationPermission(req.user!.userId, familyMemberId);
  if (!permission.allowed) res.status(403).json({ message: permission.reason || deniedMessage });
  return permission.allowed;
};
