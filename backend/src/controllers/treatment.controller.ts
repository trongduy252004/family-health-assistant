import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware';
import { FamilyMember } from '../models/FamilyMember';
import { TreatmentDoseLog } from '../models/TreatmentDoseLog';
import { TreatmentRoadmap, TreatmentRoadmapInput } from '../models/TreatmentRoadmap';
import { ensureMemberPermission, serverError } from '../utils/http';

/** Tìm lộ trình và kiểm tra quyền; trả về null (đã phản hồi lỗi) nếu không được thao tác. */
const loadOwnRoadmap = async (req: AuthRequest, res: Response, id: string, deniedMessage: string): Promise<TreatmentRoadmap | null> => {
  const roadmap = await TreatmentRoadmap.findById(id);
  if (!roadmap) {
    res.status(404).json({ message: 'Không tìm thấy lộ trình điều trị.' });
    return null;
  }
  return (await ensureMemberPermission(req, res, roadmap.getFamilyMemberId(), deniedMessage)) ? roadmap : null;
};

// 1. Lộ trình điều trị của một thành viên
export const getMemberRoadmaps = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    res.status(200).json({ roadmaps: await TreatmentRoadmap.findByMember(String(req.params.memberId)) });
  } catch (error) {
    serverError(res, 'Lỗi truy vấn lộ trình điều trị.', error);
  }
};

// 2. Tạo lộ trình kèm thuốc; Trưởng/Phó nhóm có thể áp dụng cho thêm thành viên (extraMemberIds)
export const createTreatmentRoadmap = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const input = req.body as TreatmentRoadmapInput & { extraMemberIds?: string[] };
  if (!input.familyMemberId || !input.title || !input.startDate || !input.endDate) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã thành viên, tên lộ trình, ngày bắt đầu và kết thúc.' });
    return;
  }

  try {
    if (!(await ensureMemberPermission(req, res, input.familyMemberId, 'Bạn không có quyền tạo phác đồ cho thành viên này.'))) return;

    const extras = Array.from(new Set((input.extraMemberIds || []).map(String))).filter((id) => id && id !== input.familyMemberId);
    if (extras.length) {
      const familyId = (await FamilyMember.findById(input.familyMemberId))?.getFamilyId() || '';
      const { isOwner, isDeputy } = await FamilyMember.requester(familyId, userId);
      if (!isOwner && !isDeputy) {
        res.status(403).json({ message: 'Chỉ trưởng nhóm và phó nhóm được áp dụng phác đồ cho nhiều thành viên.' });
        return;
      }
      const familyIds = new Set((await FamilyMember.listByFamily(familyId)).map((m) => m.getId()));
      if (!extras.every((id) => familyIds.has(id))) {
        res.status(400).json({ message: 'Có thành viên được chọn không thuộc nhóm gia đình này.' });
        return;
      }
    }

    const created = await TreatmentRoadmap.createForMembers([input.familyMemberId, ...extras], input, userId);
    res.status(201).json({
      message: created.length > 1 ? `Đã áp dụng lộ trình điều trị cho ${created.length} thành viên.` : 'Khởi tạo lộ trình điều trị thành công!',
      roadmap: created[0],
      totalCreated: created.length,
    });
  } catch (error) {
    serverError(res, 'Lỗi khởi tạo lộ trình điều trị.', error);
  }
};

// 3. Sửa thông tin / trạng thái lộ trình
export const updateTreatmentRoadmap = async (req: AuthRequest, res: Response): Promise<void> => {
  const id = String(req.params.id);
  try {
    if (!(await loadOwnRoadmap(req, res, id, 'Bạn không có quyền chỉnh sửa lộ trình điều trị của thành viên này.'))) return;
    const roadmap = await TreatmentRoadmap.update(id, req.body);
    res.status(200).json({ message: 'Cập nhật lộ trình điều trị thành công.', roadmap });
  } catch (error) {
    serverError(res, 'Lỗi cập nhật lộ trình.', error);
  }
};

// 4. Xoá lộ trình
export const deleteTreatmentRoadmap = async (req: AuthRequest, res: Response): Promise<void> => {
  const id = String(req.params.id);
  try {
    if (!(await loadOwnRoadmap(req, res, id, 'Bạn không có quyền chỉnh sửa lộ trình điều trị của thành viên này.'))) return;
    await TreatmentRoadmap.delete(id);
    res.status(200).json({ message: 'Xóa lộ trình điều trị thành công.' });
  } catch (error) {
    serverError(res, 'Lỗi khi xóa lộ trình.', error);
  }
};

// 5. Điểm danh uống thuốc
export const logTreatmentDose = async (req: AuthRequest, res: Response): Promise<void> => {
  const { roadmapId, logDate, timeSlot } = req.body;
  if (!roadmapId || !logDate || !timeSlot) {
    res.status(400).json({ message: 'Thiếu thông tin điểm danh uống thuốc.' });
    return;
  }
  try {
    if (!(await loadOwnRoadmap(req, res, roadmapId, 'Bạn không có quyền điểm danh uống thuốc cho thành viên này.'))) return;
    const log = await TreatmentDoseLog.record(req.body);
    res.status(201).json({ message: 'Ghi nhận tuân thủ liều thuốc thành công.', log });
  } catch (error) {
    serverError(res, 'Lỗi ghi nhận liều thuốc.', error);
  }
};

// 6. Lịch sử điểm danh của một lộ trình
export const getTreatmentDoseLogs = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    res.status(200).json({ logs: await TreatmentDoseLog.findByRoadmap(String(req.params.roadmapId)) });
  } catch (error) {
    serverError(res, 'Lỗi lấy lịch sử liều thuốc.', error);
  }
};
