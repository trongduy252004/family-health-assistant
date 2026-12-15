import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware';
import { MedicalRecord, MedicalRecordInput } from '../models/MedicalRecord';
import { ensureMemberPermission, serverError } from '../utils/http';

// 1. Tạo hồ sơ khám bệnh kèm đơn thuốc, chi phí và chỉ số xét nghiệm
export const createMedicalRecord = async (req: AuthRequest, res: Response): Promise<void> => {
  const input = req.body as MedicalRecordInput;
  const invalid = MedicalRecord.validate(input, true);
  if (invalid) {
    res.status(400).json({ message: invalid });
    return;
  }
  try {
    if (!(await ensureMemberPermission(req, res, input.familyMemberId!, 'Bạn không có quyền thêm bệnh án cho thành viên này.'))) return;
    const medicalRecord = await MedicalRecord.create(input, req.user!.userId);
    res.status(201).json({ message: 'Tạo hồ sơ khám bệnh và đơn thuốc thành công.', medicalRecord });
  } catch (error) {
    serverError(res, 'Lỗi hệ thống khi lưu hồ sơ khám bệnh.', error);
  }
};

// 2. Danh sách hồ sơ khám của thành viên (kèm đơn thuốc, chi phí, chỉ số xét nghiệm)
export const getMemberMedicalRecords = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const medicalRecords = await MedicalRecord.findByMember(req.params.familyMemberId as string);
    res.status(200).json({ medicalRecords });
  } catch (error) {
    serverError(res, 'Lỗi khi truy vấn danh sách hồ sơ khám bệnh.', error);
  }
};

// 3. Chi tiết một hồ sơ khám bệnh
export const getMedicalRecordDetail = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const medicalRecord = await MedicalRecord.findDetailById(req.params.id as string);
    if (!medicalRecord) {
      res.status(404).json({ message: 'Không tìm thấy hồ sơ khám bệnh.' });
      return;
    }
    res.status(200).json({ medicalRecord });
  } catch (error) {
    serverError(res, 'Lỗi khi lấy chi tiết hồ sơ khám bệnh.', error);
  }
};

// 4. Cập nhật hồ sơ khám bệnh
export const updateMedicalRecord = async (req: AuthRequest, res: Response): Promise<void> => {
  const id = req.params.id as string;
  const input = req.body as MedicalRecordInput;
  try {
    const existing = await MedicalRecord.findById(id);
    if (!existing) {
      res.status(404).json({ message: 'Không tìm thấy hồ sơ khám bệnh để cập nhật.' });
      return;
    }
    if (!(await ensureMemberPermission(req, res, existing.getFamilyMemberId(), 'Bạn không có quyền chỉnh sửa bệnh án của thành viên này.'))) return;
    const invalid = MedicalRecord.validate(input, false);
    if (invalid) {
      res.status(400).json({ message: invalid });
      return;
    }
    const medicalRecord = await MedicalRecord.update(id, input, req.user!.userId);
    res.status(200).json({ message: 'Cập nhật hồ sơ khám bệnh thành công.', medicalRecord });
  } catch (error) {
    serverError(res, 'Lỗi khi cập nhật hồ sơ khám bệnh.', error);
  }
};

// 5. Xoá hồ sơ khám bệnh (giữ khoản chi trong thống kê)
export const deleteMedicalRecord = async (req: AuthRequest, res: Response): Promise<void> => {
  const id = req.params.id as string;
  try {
    const existing = await MedicalRecord.findById(id);
    if (!existing) {
      res.status(404).json({ message: 'Không tìm thấy hồ sơ khám bệnh để xóa.' });
      return;
    }
    if (!(await ensureMemberPermission(req, res, existing.getFamilyMemberId(), 'Bạn không có quyền xóa bệnh án của thành viên này.'))) return;
    await MedicalRecord.delete(id);
    res.status(200).json({ message: 'Đã xóa hồ sơ khám bệnh thành công.' });
  } catch (error) {
    serverError(res, 'Lỗi khi xóa hồ sơ khám bệnh.', error);
  }
};
