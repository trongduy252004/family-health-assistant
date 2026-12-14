import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware';
import { MedicalExpense, MedicalExpenseInput } from '../models/MedicalExpense';
import { ensureMemberPermission, serverError } from '../utils/http';

// 1. Ghi nhận chi phí khám chữa bệnh (gia đình tự chi trả toàn bộ)
export const addMedicalExpense = async (req: AuthRequest, res: Response): Promise<void> => {
  const input = req.body as MedicalExpenseInput;
  if (!input.familyMemberId || !input.expenseDate) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã thành viên và ngày phát sinh chi phí.' });
    return;
  }
  try {
    if (!(await ensureMemberPermission(req, res, input.familyMemberId, 'Bạn không có quyền thêm chi phí y tế cho thành viên này.'))) return;
    const expense = await MedicalExpense.create(input);
    res.status(201).json({ message: 'Ghi nhận chi phí y tế thành công.', expense });
  } catch (error) {
    if (error instanceof RangeError) {
      res.status(400).json({ message: error.message });
      return;
    }
    serverError(res, 'Lỗi khi lưu chi phí y tế.', error);
  }
};

// 2. Danh sách và tổng chi phí của một thành viên
export const getMemberExpensesSummary = async (req: AuthRequest, res: Response): Promise<void> => {
  const familyMemberId = req.params.familyMemberId as string;
  try {
    const [summary, expenses] = await Promise.all([
      MedicalExpense.totalsByMember(familyMemberId),
      MedicalExpense.findByMember(familyMemberId),
    ]);
    res.status(200).json({ summary, expenses });
  } catch (error) {
    serverError(res, 'Lỗi khi lấy thống kê chi phí.', error);
  }
};

// 3. Thống kê chi phí toàn bộ hộ gia đình (theo thành viên, theo loại và danh sách chi tiết)
export const getFamilyExpensesStats = async (req: AuthRequest, res: Response): Promise<void> => {
  const familyId = req.params.familyId as string;
  try {
    const [overall, memberBreakdown, categoryBreakdown, allExpenses] = await Promise.all([
      MedicalExpense.totalsByFamily(familyId),
      MedicalExpense.totalsByFamilyMember(familyId),
      MedicalExpense.totalsByCategory(familyId),
      MedicalExpense.findByFamily(familyId),
    ]);
    res.status(200).json({ overall, memberBreakdown, categoryBreakdown, allExpenses });
  } catch (error) {
    serverError(res, 'Lỗi khi tính toán chi phí gia đình.', error);
  }
};

// 4. Xoá khoản chi phí y tế
export const deleteMedicalExpense = async (req: AuthRequest, res: Response): Promise<void> => {
  const id = req.params.id as string;
  try {
    const expense = await MedicalExpense.findById(id);
    if (!expense) {
      res.status(404).json({ message: 'Không tìm thấy khoản chi phí này.' });
      return;
    }
    if (!(await ensureMemberPermission(req, res, expense.getFamilyMemberId(), 'Bạn không có quyền xóa khoản chi này.'))) return;
    await MedicalExpense.delete(id);
    res.status(200).json({ message: 'Đã xóa khoản chi phí y tế thành công.' });
  } catch (error) {
    serverError(res, 'Lỗi khi xóa chi phí y tế.', error);
  }
};
