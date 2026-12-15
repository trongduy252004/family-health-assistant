import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware';
import { FamilyMember } from '../models/FamilyMember';
import { CustomVaccineInput, DoseIntervalError, VaccineSchedule } from '../models/VaccineSchedule';
import { VaccineDiseaseInfo } from '../models/VaccineDiseaseInfo';
import { VaccineScheduleCatalog } from '../models/VaccineScheduleCatalog';
import { ensureMemberPermission, serverError } from '../utils/http';

/** Tìm mũi tiêm và kiểm tra quyền; trả về null (đã phản hồi lỗi) nếu không được thao tác. */
const loadOwnShot = async (req: AuthRequest, res: Response, deniedMessage: string): Promise<VaccineSchedule | null> => {
  const shot = await VaccineSchedule.findById(String(req.params.id));
  if (!shot) {
    res.status(404).json({ message: 'Không tìm thấy mũi tiêm.' });
    return null;
  }
  return (await ensureMemberPermission(req, res, shot.getFamilyMemberId(), deniedMessage)) ? shot : null;
};

// 1. Sổ tiêm chủng của một thành viên. Chưa tạo sổ thì trả về ngày sinh có sẵn để người dùng xác nhận trước khi sinh lịch.
export const getMemberVaccineSchedule = async (req: AuthRequest, res: Response): Promise<void> => {
  const memberId = String(req.params.memberId);
  try {
    if (!(await FamilyMember.canView(memberId, req.user!.userId))) {
      res.status(403).json({ message: 'Bạn không có quyền xem lịch tiêm chủng của thành viên này.' });
      return;
    }
    const member = await FamilyMember.findById(memberId);
    if (!member) {
      res.status(404).json({ message: 'Không tìm thấy thành viên.' });
      return;
    }
    const hiddenDiseases = member.getVaccineHiddenDiseases();
    const vaccines = await VaccineSchedule.findByMember(memberId, hiddenDiseases);
    const birthDate = member.getDateOfBirth();
    const hasProfile = vaccines.length > 0 || hiddenDiseases.length > 0;
    res.status(200).json({
      vaccines,
      hiddenDiseases,
      hasProfile,
      needsBirthDate: !hasProfile && !birthDate,
      birthDate,
      memberName: member.getDisplayName(),
    });
  } catch (error) {
    serverError(res, 'Lỗi truy vấn lộ trình tiêm chủng.', error);
  }
};

// 2. Sinh (lại) lịch tiêm theo ngày sinh; mũi đã tiêm được giữ nguyên
export const generateVaccineSchedule = async (req: AuthRequest, res: Response): Promise<void> => {
  const memberId = String(req.params.memberId);
  const { birthDate } = req.body;
  if (!birthDate || isNaN(new Date(birthDate).getTime())) {
    res.status(400).json({ message: 'Vui lòng cung cấp ngày sinh hợp lệ (YYYY-MM-DD) để tạo lịch tiêm chủng.' });
    return;
  }
  try {
    if (!(await FamilyMember.canView(memberId, req.user!.userId))) {
      res.status(403).json({ message: 'Bạn không có quyền tạo lịch tiêm chủng cho thành viên này.' });
      return;
    }
    await FamilyMember.setDateOfBirth(memberId, String(birthDate).slice(0, 10));
    const { created, preservedCount } = await VaccineSchedule.generateForMember(memberId, String(birthDate).slice(0, 10));
    res.status(201).json({
      message: `Đã sinh lộ trình tiêm chủng thành công! ${preservedCount} mũi đã ghi nhận được giữ nguyên.`,
      vaccines: created,
      preservedCount,
    });
  } catch (error) {
    serverError(res, 'Lỗi sinh lộ trình tiêm chủng.', error);
  }
};

// 3. Ghi nhận đã tiêm / bỏ qua một mũi
export const recordVaccineShot = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const shot = await loadOwnShot(req, res, 'Bạn không có quyền ghi nhận mũi tiêm này.');
    if (!shot) return;
    const vaccine = await shot.recordShot(req.body);
    res.status(200).json({ message: 'Ghi nhận mũi tiêm thành công!', vaccine });
  } catch (error) {
    if (error instanceof RangeError) {
      res.status(400).json({ message: error.message });
      return;
    }
    serverError(res, 'Lỗi ghi nhận mũi tiêm.', error);
  }
};

// 4. Thêm mũi ngoài phác đồ (có thể áp dụng cho nhiều thành viên)
export const addCustomVaccine = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const input = req.body as CustomVaccineInput;
  if (!input.familyMemberId || !input.vaccineName) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã thành viên và tên vắc-xin/phác đồ.' });
    return;
  }

  try {
    if (!(await ensureMemberPermission(req, res, input.familyMemberId, 'Bạn không có quyền thêm mũi tiêm cho thành viên này.'))) return;

    const familyId = (await FamilyMember.findById(input.familyMemberId))?.getFamilyId();
    const familyMembers = familyId ? await FamilyMember.listByFamily(familyId) : [];
    const familyIds = new Set(familyMembers.map((m) => m.getId()));
    const extras = Array.from(new Set((input.memberIds || []).map(String))).filter((id) => id && id !== input.familyMemberId);
    let targets = [input.familyMemberId];

    if (extras.length && familyId) {
      const { isOwner, isDeputy } = await FamilyMember.requester(familyId, userId);
      if (!isOwner && !isDeputy) {
        res.status(403).json({ message: 'Chỉ trưởng nhóm và phó nhóm được áp dụng cho nhiều thành viên.' });
        return;
      }
      if (!extras.every((id) => familyIds.has(id))) {
        res.status(400).json({ message: 'Có thành viên được chọn không thuộc nhóm gia đình này.' });
        return;
      }
      targets = [input.familyMemberId, ...extras];
    } else if (input.applyToAll === true) {
      const allowed: string[] = [];
      for (const member of familyMembers) {
        if ((await FamilyMember.checkOperationPermission(userId, member.getId())).allowed) allowed.push(member.getId());
      }
      if (allowed.length) targets = allowed;
    }

    const disease = input.diseasePrevented?.trim() || input.vaccineName.trim();
    if (input.checkInterval === true) {
      const date = String(input.administeredDate || input.scheduledDate || new Date().toISOString()).slice(0, 10);
      await VaccineSchedule.ensureDoseInterval(input.familyMemberId, disease, input.vaccineName, date, Number(input.doseOrder));
    }

    const vaccine = await VaccineSchedule.addCustom(input, targets);
    res.status(201).json({
      message:
        targets.length > 1
          ? `Đã thêm mũi tiêm thành công cho ${targets.length} thành viên!`
          : `Đã thêm mũi tiêm ${input.doseName?.trim() || 'Mũi tiêm bổ sung'} (${input.vaccineName.trim()}) thành công!`,
      vaccine,
      totalAdded: targets.length,
      protectionInfo: VaccineSchedule.protectionInfo(disease, input.vaccineName),
    });
  } catch (error) {
    if (error instanceof DoseIntervalError) {
      res.status(409).json({
        code: 'DOSE_INTERVAL_TOO_SHORT',
        message: error.message,
        requiredDays: error.requiredDays,
        earliestValidDate: error.earliestValidDate,
      });
      return;
    }
    serverError(res, 'Lỗi thêm mũi tiêm.', error);
  }
};

// 5. Xoá mũi tiêm (mũi phác đồ chuẩn đã tiêm thì không được xoá)
export const deleteVaccine = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const shot = await loadOwnShot(req, res, 'Bạn không có quyền xóa mũi tiêm này.');
    if (!shot) return;
    if (!shot.canBeDeleted()) {
      res.status(400).json({ message: 'Không thể xóa mũi tiêm đã được ghi nhận. Vui lòng cập nhật thông tin nếu cần.' });
      return;
    }
    await VaccineSchedule.delete(String(req.params.id));
    res.status(200).json({ message: 'Xóa mũi tiêm thành công.' });
  } catch (error) {
    serverError(res, 'Lỗi khi xóa mũi tiêm.', error);
  }
};

// 6. Các mũi sắp đến hạn của cả gia đình (widget trang chủ)
export const getUpcomingVaccinesForFamily = async (req: AuthRequest, res: Response): Promise<void> => {
  const familyId = String(req.params.familyId);
  try {
    if (!(await FamilyMember.canViewFamily(familyId, req.user!.userId))) {
      res.status(403).json({ message: 'Bạn không có quyền xem dữ liệu gia đình này.' });
      return;
    }
    res.status(200).json({ upcoming: await VaccineSchedule.findUpcomingForFamily(familyId) });
  } catch (error) {
    serverError(res, 'Lỗi lấy danh sách mũi tiêm sắp đến.', error);
  }
};

// 7. Lưu danh sách bệnh không theo dõi (mũi tiêm vẫn giữ, chỉ ẩn khỏi danh sách và lịch nhắc)
export const updateVaccineTracking = async (req: AuthRequest, res: Response): Promise<void> => {
  const memberId = String(req.params.memberId);
  const diseases = req.body?.hiddenDiseases;
  if (!Array.isArray(diseases)) {
    res.status(400).json({ message: 'Danh sách bệnh không hợp lệ.' });
    return;
  }
  try {
    if (!(await ensureMemberPermission(req, res, memberId, 'Bạn không có quyền chỉnh sổ tiêm chủng của thành viên này.'))) return;
    const hiddenDiseases = await VaccineSchedule.setHiddenDiseases(memberId, diseases);
    res.status(200).json({ message: 'Đã lưu danh sách mũi tiêm theo dõi.', hiddenDiseases });
  } catch (error) {
    serverError(res, 'Lỗi lưu danh sách mũi tiêm theo dõi.', error);
  }
};

// 8. Thông tin các bệnh có vắc-xin phòng
export const getVaccineDiseaseInfo = async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    res.status(200).json({ diseases: await VaccineDiseaseInfo.findAllDetails() });
  } catch (error) {
    serverError(res, 'Không thể tải thông tin bệnh.', error);
  }
};

// 9. Danh mục mốc tiêm chuẩn
export const getVaccineScheduleCatalog = async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    res.status(200).json({ templates: await VaccineScheduleCatalog.findAllDetails() });
  } catch (error) {
    serverError(res, 'Không thể tải danh mục lịch tiêm chuẩn.', error);
  }
};
