import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware';
import { VitalSign } from '../models/VitalSign';
import { ensureMemberPermission, serverError } from '../utils/http';

// 1. Ghi một lần đo
export const addVitalSign = async (req: AuthRequest, res: Response): Promise<void> => {
  const input = req.body;
  if (!input.familyMemberId) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã thành viên được đo.' });
    return;
  }
  const error = VitalSign.validate(input);
  if (error) {
    res.status(400).json({ message: error });
    return;
  }
  try {
    if (!(await ensureMemberPermission(req, res, input.familyMemberId, 'Bạn không có quyền thêm sinh hiệu cho thành viên này.'))) return;
    const vitalSign = await VitalSign.create(input, req.user!.userId);
    res.status(201).json({ message: 'Ghi nhận chỉ số sinh hiệu thành công.', vitalSign });
  } catch (err) {
    serverError(res, 'Lỗi khi lưu chỉ số sinh hiệu.', err);
  }
};

// 2. Lịch sử đo của một thành viên (mới nhất trước)
export const getMemberVitalSigns = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    res.status(200).json({ vitalSigns: await VitalSign.findByMember(String(req.params.familyMemberId)) });
  } catch (err) {
    serverError(res, 'Lỗi khi truy vấn lịch sử sinh hiệu.', err);
  }
};

// 3. Sửa một lần đo
export const updateVitalSign = async (req: AuthRequest, res: Response): Promise<void> => {
  const id = String(req.params.id);
  try {
    const existing = await VitalSign.findById(id);
    if (!existing) {
      res.status(404).json({ message: 'Không tìm thấy dữ liệu sinh hiệu.' });
      return;
    }
    if (!(await ensureMemberPermission(req, res, existing.getFamilyMemberId(), 'Bạn không có quyền chỉnh sửa sinh hiệu của thành viên này.'))) return;
    const error = VitalSign.validate(req.body);
    if (error) {
      res.status(400).json({ message: error });
      return;
    }
    const vitalSign = await VitalSign.update(id, req.body);
    res.status(200).json({ message: 'Cập nhật chỉ số sinh hiệu thành công.', vitalSign });
  } catch (err) {
    serverError(res, 'Lỗi khi cập nhật sinh hiệu.', err);
  }
};

// 4. Xoá một lần đo
export const deleteVitalSign = async (req: AuthRequest, res: Response): Promise<void> => {
  const id = String(req.params.id);
  try {
    const existing = await VitalSign.findById(id);
    if (!existing) {
      res.status(404).json({ message: 'Không tìm thấy bản ghi sinh hiệu.' });
      return;
    }
    if (!(await ensureMemberPermission(req, res, existing.getFamilyMemberId(), 'Bạn không có quyền xóa sinh hiệu của thành viên này.'))) return;
    await VitalSign.delete(id);
    res.status(200).json({ message: 'Đã xóa bản ghi sinh hiệu.' });
  } catch (err) {
    serverError(res, 'Lỗi khi xóa bản ghi sinh hiệu.', err);
  }
};
