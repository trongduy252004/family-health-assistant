import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware';
import { FamilyMember } from '../models/FamilyMember';
import { serverError } from '../utils/http';
import { analyzeVitalsTrend, computeMedicationAdherence } from '../services/healthInsights.service';

const parseDays = (v: unknown, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const getVitalsTrend = async (req: AuthRequest, res: Response): Promise<void> => {
  const memberId = String(req.params.memberId);
  try {
    if (!(await FamilyMember.canView(memberId, req.user!.userId))) {
      res.status(403).json({ message: 'Bạn không có quyền xem dữ liệu của thành viên này.' });
      return;
    }
    const data = await analyzeVitalsTrend(memberId, parseDays(req.query.days, 30), req.query.ai !== 'false');
    res.status(200).json({ success: true, data });
  } catch (error) {
    serverError(res, 'Lỗi khi phân tích xu hướng sinh hiệu.', error);
  }
};

export const getMedicationAdherence = async (req: AuthRequest, res: Response): Promise<void> => {
  const memberId = String(req.params.memberId);
  try {
    if (!(await FamilyMember.canView(memberId, req.user!.userId))) {
      res.status(403).json({ message: 'Bạn không có quyền xem dữ liệu của thành viên này.' });
      return;
    }
    const data = await computeMedicationAdherence(memberId, parseDays(req.query.days, 30), req.query.ai !== 'false');
    res.status(200).json({ success: true, data });
  } catch (error) {
    serverError(res, 'Lỗi khi tính báo cáo tuân thủ dùng thuốc.', error);
  }
};
