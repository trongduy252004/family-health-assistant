import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware';
import { FamilyMember } from '../models/FamilyMember';
import { buildFamilySummaryReport } from '../services/familyReport.service';
import { serverError } from '../utils/http';

// Báo cáo sức khoẻ gia đình (familyId là mã nhóm, hoặc mã hồ sơ cá nhân nếu chưa vào nhóm)
export const getFamilySummaryReport = async (req: AuthRequest, res: Response): Promise<void> => {
  const familyId = String(req.params.familyId);
  const userId = req.user!.userId;
  const months = Math.min(24, Math.max(1, Number(req.query.months) || 6));
  try {
    if (!(await FamilyMember.canViewFamily(familyId, userId)) && !(await FamilyMember.canView(familyId, userId))) {
      res.status(403).json({ message: 'Bạn không thuộc gia đình này.' });
      return;
    }
    res.status(200).json({ data: await buildFamilySummaryReport(familyId, months) });
  } catch (error) {
    serverError(res, 'Lỗi khi tổng hợp báo cáo gia đình.', error);
  }
};
