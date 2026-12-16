import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware';
import { Family } from '../models/Family';
import { FamilyMember, isValidBirthDate } from '../models/FamilyMember';
import { User } from '../models/User';
import { withTransaction } from '../models/base';
import { serverError } from '../utils/http';

const INVALID_DOB = 'Ngày sinh không hợp lệ: phải từ năm 1900 trở đi và không phải ngày trong tương lai.';
const INVALID_ACCOUNT = 'Tên đăng nhập phải là Email hợp lệ, Số điện thoại (8-15 chữ số) hoặc Tên tài khoản (từ 3 ký tự trở lên).';

// 1. Tạo nhóm gia đình (người tạo là Trưởng nhóm)
export const createFamily = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const { familyName, memberDisplayName, relationship } = req.body;
  if (!familyName || !memberDisplayName) {
    res.status(400).json({ message: 'Vui lòng nhập tên gia đình và tên hiển thị của bạn.' });
    return;
  }

  if (await FamilyMember.findCurrentMembership(userId)) {
    res.status(400).json({
      message: 'Bạn đã tham gia một nhóm gia đình rồi. Mỗi tài khoản chỉ thuộc một nhóm gia đình tại một thời điểm. Vui lòng rời nhóm hiện tại trước khi tạo nhóm mới.',
    });
    return;
  }

  try {
    const { family, membership } = await withTransaction(async (client) => {
      const family = await Family.create(familyName, userId, client);
      const membership = await FamilyMember.joinFamily(client, {
        familyId: family.getId(),
        userId,
        displayName: memberDisplayName,
        relationship: relationship || 'Trưởng nhóm',
        role: 'owner',
      });
      return { family, membership };
    });
    res.status(201).json({ message: 'Tạo không gian gia đình thành công.', family, membership });
  } catch (error) {
    serverError(res, 'Lỗi khi tạo gia đình.', error);
  }
};

// 2. Tham gia nhóm bằng mã mời / mã QR
export const joinFamilyByCode = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const { inviteCode, displayName, relationship } = req.body;
  if (!inviteCode || !String(inviteCode).trim()) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã mời gia đình.' });
    return;
  }

  try {
    const family = await Family.findByInviteCode(Family.normalizeInviteCode(inviteCode));
    if (!family) {
      res.status(404).json({ message: 'Mã mời gia đình không tồn tại hoặc không chính xác.' });
      return;
    }

    const current = await FamilyMember.findCurrentMembership(userId);
    if (current?.getFamilyId() === family.getId()) {
      res.status(409).json({ message: 'Bạn đã là thành viên của gia đình này rồi.' });
      return;
    }
    if (current) {
      // Nhóm cũ chỉ có mình người này (nhóm nháp): tự giải tán để vào nhóm mới
      const othersInOldFamily = (await FamilyMember.listByFamily(current.getFamilyId()!)).length - 1;
      if (othersInOldFamily > 0) {
        res.status(400).json({
          message: `Bạn đang là thành viên của nhóm "${current.getFamilyName()}". Mỗi tài khoản chỉ thuộc một nhóm gia đình tại một thời điểm. Vui lòng rời nhóm hiện tại trước khi tham gia nhóm mới.`,
        });
        return;
      }
      await Family.dissolve(current.getFamilyId()!);
    }

    const finalDisplayName = String(displayName || '').trim() || (await User.findById(userId))?.getFullName() || 'Thành viên';
    const membership = await FamilyMember.joinFamily(undefined, {
      familyId: family.getId(),
      userId,
      displayName: finalDisplayName,
      relationship: String(relationship || '').trim() || 'Thành viên',
      role: 'member',
    });
    res.status(200).json({
      message: `Tham gia gia đình ${family.getName()} thành công với tư cách Thành viên.`,
      family,
      membership,
    });
  } catch (error) {
    serverError(res, 'Lỗi khi gia nhập gia đình.', error);
  }
};

// 3. Các hồ sơ người dùng được xem (cả nhóm, hoặc hồ sơ cá nhân nếu chưa vào nhóm)
export const getMyFamilies = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  try {
    const user = await User.findById(userId);
    const families = await FamilyMember.listForUser(userId, user?.getFullName() || 'Bản thân');
    res.status(200).json({ families });
  } catch (error) {
    serverError(res, 'Lỗi khi lấy danh sách gia đình.', error);
  }
};

// 3b. Danh sách thành viên của một nhóm
export const getFamilyMembers = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const { familyId } = req.params;
  try {
    if (!(await FamilyMember.canViewFamily(String(familyId), userId))) {
      res.status(403).json({ message: 'Bạn không có quyền xem thông tin gia đình này.' });
      return;
    }
    res.status(200).json({ members: await FamilyMember.listByFamily(String(familyId)) });
  } catch (error) {
    serverError(res, 'Lỗi khi lấy danh sách thành viên gia đình.', error);
  }
};

// 4. Thêm hồ sơ người phụ thuộc (có thể tạo kèm tài khoản đăng nhập)
export const createDependentProfile = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const { familyId, displayName, relationship, dateOfBirth, managerIds, account, password } = req.body;
  if (!familyId || !String(displayName || '').trim()) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã gia đình và tên người phụ thuộc.' });
    return;
  }
  if (dateOfBirth && !isValidBirthDate(dateOfBirth)) {
    res.status(400).json({ message: INVALID_DOB });
    return;
  }

  try {
    if (!(await FamilyMember.findInFamily(familyId, userId))) {
      res.status(403).json({ message: 'Bạn phải là thành viên gia đình để thêm hồ sơ phụ thuộc.' });
      return;
    }
    const name = String(displayName).trim();

    // Tạo kèm tài khoản đăng nhập: hồ sơ là thành viên độc lập
    if (account && String(account).trim()) {
      if (!password || String(password).length < 8) {
        res.status(400).json({ message: 'Mật khẩu tài khoản phải có ít nhất 8 ký tự.' });
        return;
      }
      const identity = User.parseAccount(account);
      if (!identity) {
        res.status(400).json({ message: INVALID_ACCOUNT });
        return;
      }
      if (await User.isAccountTaken(identity)) {
        res.status(409).json({ message: 'Email, Số điện thoại hoặc Tên đăng nhập này đã được sử dụng. Vui lòng chọn tài khoản khác.' });
        return;
      }

      const { user, member } = await withTransaction(async (client) => {
        const user = await User.create({ fullName: name, ...identity, password, dateOfBirth }, client);
        const member = await FamilyMember.createForUser(client, {
          familyId,
          userId: user.getId(),
          displayName: name,
          relationship: String(relationship || '').trim(),
          dateOfBirth,
        });
        return { user, member };
      });
      res.status(201).json({
        message: `Tạo hồ sơ và tài khoản đăng nhập (${String(account).trim()}) thành công!`,
        member,
        user: { id: user.getId(), fullName: user.getFullName(), account: user.getAccount() },
      });
      return;
    }

    const chosen = Array.isArray(managerIds) ? await FamilyMember.resolveManagerUserIds(familyId, managerIds) : [];
    const member = await FamilyMember.createDependent({
      familyId,
      displayName: name,
      relationship: String(relationship || '').trim(),
      dateOfBirth,
      managerIds: chosen.length ? chosen : [userId],
    });
    res.status(201).json({ message: 'Tạo hồ sơ thành viên phụ thuộc thành công.', member });
  } catch (error) {
    serverError(res, 'Lỗi khi tạo hồ sơ phụ thuộc.', error);
  }
};

// 5. Trưởng nhóm đổi vai trò thành viên (Phó nhóm / Thành viên)
export const assignRole = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const { familyId, targetMemberId, newRole } = req.body;
  if (!familyId || !targetMemberId || !['deputy', 'member'].includes(newRole)) {
    res.status(400).json({ message: 'Vui lòng chọn thành viên và vai trò hợp lệ (deputy/member).' });
    return;
  }

  try {
    const { isOwner } = await FamilyMember.requester(familyId, userId);
    if (!isOwner) {
      res.status(403).json({ message: 'Chỉ Trưởng nhóm mới có quyền chỉ định hoặc thay đổi vai trò thành viên.' });
      return;
    }
    const target = await FamilyMember.findByIdOrUser(targetMemberId);
    if (!target || target.getFamilyId() !== familyId) {
      res.status(404).json({ message: 'Không tìm thấy thành viên trong gia đình.' });
      return;
    }
    await FamilyMember.setRole(target.getId(), newRole);
    res.status(200).json({ message: `Cập nhật vai trò thành công: ${newRole === 'deputy' ? 'Phó nhóm' : 'Thành viên'}.` });
  } catch (error) {
    serverError(res, 'Lỗi khi phân quyền thành viên.', error);
  }
};

// 6. Xoá thành viên khỏi nhóm
export const removeMember = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const { targetMemberId } = req.body;
  if (!targetMemberId) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã thành viên cần xóa.' });
    return;
  }

  try {
    const target = await FamilyMember.findByIdOrUser(targetMemberId);
    const familyId = target?.getFamilyId();
    if (!target || !familyId) {
      res.status(404).json({ message: 'Không tìm thấy thành viên trong gia đình.' });
      return;
    }

    const { member: requester, isOwner, isDeputy } = await FamilyMember.requester(familyId, userId);

    if (target.getRole() === 'owner' || target.getUserId() === userId || target.getId() === requester?.getId()) {
      res.status(400).json({
        message: 'Tài khoản Trưởng nhóm không thể bị xóa theo cách này. Nếu muốn chuyển giao hoặc giải tán, vui lòng sử dụng chức năng Chuyển nhượng quyền Trưởng nhóm hoặc Giải tán nhóm gia đình.',
      });
      return;
    }

    if (target.getIsDependent()) {
      if (!isOwner) {
        res.status(403).json({ message: 'Chỉ có Trưởng nhóm mới có quyền xóa tài khoản phụ thuộc.' });
        return;
      }
      await FamilyMember.delete(target.getId());
      res.status(200).json({ message: 'Đã xóa tài khoản phụ thuộc thành công.' });
      return;
    }

    if (!isOwner && !(isDeputy && target.getRole() === 'member')) {
      res.status(403).json({ message: 'Bạn không có quyền xóa thành viên này. Chỉ Trưởng nhóm hoặc Phó nhóm mới có quyền thực hiện.' });
      return;
    }

    // Hồ sơ phụ thuộc do người bị xoá quản lý được chuyển cho Trưởng nhóm
    const owner = (await FamilyMember.listByFamily(familyId)).find((m) => m.getRole() === 'owner');
    const newManager = owner?.getUserId() || userId;
    await FamilyMember.reassignDependents(familyId, [target.getUserId(), target.getId()].filter(Boolean) as string[], newManager);
    await FamilyMember.detach(target.getId());
    res.status(200).json({ message: 'Đã xóa thành viên ra khỏi nhóm gia đình. Dữ liệu cá nhân của thành viên được bảo toàn.' });
  } catch (error) {
    serverError(res, 'Lỗi khi xóa thành viên.', error);
  }
};

// 7. Chuyển quyền Trưởng nhóm
export const transferOwner = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const { familyId, targetMemberId } = req.body;
  try {
    const family = await Family.findById(familyId);
    const { member: currentOwner, isOwner } = await FamilyMember.requester(familyId, userId);
    if (!family || !isOwner) {
      res.status(403).json({ message: 'Chỉ Trưởng nhóm mới có quyền chuyển nhượng quyền quản lý nhóm.' });
      return;
    }
    const target = await FamilyMember.findByIdOrUser(targetMemberId);
    if (!target || target.getFamilyId() !== familyId) {
      res.status(404).json({ message: 'Không tìm thấy thành viên trong gia đình.' });
      return;
    }

    if (currentOwner) await FamilyMember.setRole(currentOwner.getId(), 'member');
    await FamilyMember.setRole(target.getId(), 'owner');
    if (target.getUserId()) await Family.setCreator(familyId, target.getUserId()!);
    res.status(200).json({ message: 'Chuyển nhượng quyền Trưởng nhóm thành công.' });
  } catch (error) {
    serverError(res, 'Lỗi khi chuyển nhượng quyền trưởng nhóm.', error);
  }
};

// 7b. Đổi người quản lý chính của hồ sơ phụ thuộc
export const transferDependentManager = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const { familyId, targetMemberId, newManagerUserId } = req.body;
  if (!familyId || !targetMemberId || !newManagerUserId) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã gia đình, mã thành viên phụ thuộc và người chăm sóc mới.' });
    return;
  }

  try {
    const target = await FamilyMember.findById(targetMemberId);
    if (!target || target.getFamilyId() !== familyId) {
      res.status(404).json({ message: 'Không tìm thấy thành viên phụ thuộc.' });
      return;
    }
    if (!target.getIsDependent()) {
      res.status(400).json({ message: 'Chức năng chuyển quyền quản lý chỉ áp dụng cho thành viên phụ thuộc.' });
      return;
    }

    const { isOwner, isDeputy } = await FamilyMember.requester(familyId, userId);
    const isCurrentManager = target.isManagedBy(userId);
    if (!isOwner && !isDeputy && !isCurrentManager) {
      res.status(403).json({ message: 'Bạn không có quyền chuyển đổi người quản lý thành viên này.' });
      return;
    }

    const [newManagerId] = await FamilyMember.resolveManagerUserIds(familyId, [newManagerUserId]);
    if (!newManagerId) {
      res.status(400).json({ message: 'Người quản lý mới phải là một thành viên sử dụng app độc lập trong gia đình.' });
      return;
    }

    // Người quản lý chính cũ (và người đang tự chuyển giao) rời danh sách; người mới đứng đầu
    const previousMain = target.getManagerIds()[0];
    const managers = target
      .getManagerIds()
      .filter((id) => id !== previousMain && !(isCurrentManager && !isOwner && id === userId) && id !== newManagerId);
    await FamilyMember.setManagers(target.getId(), [newManagerId, ...managers]);

    const newManager = await FamilyMember.findInFamily(familyId, newManagerId);
    res.status(200).json({
      message: `Đã chuyển quyền quản lý "${target.getDisplayName()}" cho ${newManager?.getDisplayName()} thành công.`,
    });
  } catch (error) {
    serverError(res, 'Lỗi khi chuyển quyền chăm sóc thành viên phụ thuộc.', error);
  }
};

// 8. Giải tán nhóm (chỉ Trưởng nhóm); dữ liệu sức khoẻ của mọi người được giữ nguyên
export const dissolveFamily = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const { familyId } = req.body;
  if (!familyId) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã nhóm gia đình.' });
    return;
  }

  try {
    const family = await Family.findById(familyId);
    const { isOwner } = await FamilyMember.requester(familyId, userId);
    if (!family || !isOwner) {
      res.status(403).json({ message: 'Chỉ có Trưởng nhóm mới có quyền giải tán nhóm gia đình.' });
      return;
    }
    await Family.dissolve(familyId);
    res.status(200).json({
      message: 'Đã giải tán nhóm gia đình thành công. Toàn bộ dữ liệu cá nhân của các thành viên được bảo toàn nguyên vẹn.',
      familyDeleted: true,
    });
  } catch (error) {
    serverError(res, 'Lỗi khi giải tán nhóm gia đình.', error);
  }
};

// 9. Mã QR mời vào nhóm
export const getFamilyQRCode = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const family = await Family.findById(String(req.params.familyId));
    if (!family) {
      res.status(404).json({ message: 'Không tìm thấy thông tin nhóm gia đình.' });
      return;
    }
    res.status(200).json({ family, qrPayload: family.getQrPayload() });
  } catch (error) {
    serverError(res, 'Lỗi khi tạo mã QR.', error);
  }
};

// 10. Rời nhóm: Trưởng nhóm rời thì quyền chuyển cho Phó nhóm rồi Thành viên; người cuối cùng rời thì nhóm tự giải tán
export const leaveFamily = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const { familyId, successorMemberId } = req.body;
  if (!familyId) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã nhóm gia đình.' });
    return;
  }

  try {
    const member = (await FamilyMember.findInFamily(familyId, userId)) || (await FamilyMember.findCurrentMembership(userId));
    const actualFamilyId = member?.getFamilyId();
    if (!member || !actualFamilyId) {
      res.status(404).json({ message: 'Bạn không phải là thành viên của nhóm gia đình này.' });
      return;
    }

    const family = await Family.findById(actualFamilyId);
    const isOwner = member.getRole() === 'owner' || Boolean(family?.isCreatedBy(userId));
    const others = await FamilyMember.listSuccessors(actualFamilyId, member.getId());

    let successor: FamilyMember | undefined;
    if (isOwner) {
      if (!others.length) {
        await Family.dissolve(actualFamilyId);
        res.status(200).json({
          message: 'Bạn là thành viên cuối cùng rời nhóm. Nhóm gia đình đã được giải tán tự động. Toàn bộ dữ liệu cá nhân của bạn được bảo toàn trọn vẹn.',
          familyDeleted: true,
        });
        return;
      }
      successor = others.find((m) => m.getId() === successorMemberId || m.getUserId() === successorMemberId) || others[0];
      await FamilyMember.setRole(successor.getId(), 'owner', 'Trưởng nhóm');
      if (successor.getUserId()) await Family.setCreator(actualFamilyId, successor.getUserId()!);
    }

    // Hồ sơ phụ thuộc người này đang quản lý: giao cho người quản lý còn lại, hoặc người kế nhiệm
    const fallbackManager =
      successor?.getUserId() || others.find((m) => m.getRole() === 'owner')?.getUserId() || others[0]?.getUserId() || null;
    for (const dependent of await FamilyMember.listDependents(actualFamilyId)) {
      if (!dependent.isManagedBy(userId, member.getId())) continue;
      const remaining = dependent.getManagerIds().filter((id) => id !== userId && id !== member.getId());
      await FamilyMember.setManagers(dependent.getId(), remaining.length ? remaining : fallbackManager ? [fallbackManager] : []);
    }

    await FamilyMember.detach(member.getId());

    if ((await FamilyMember.countIndependent(actualFamilyId)) === 0) {
      await Family.dissolve(actualFamilyId);
      res.status(200).json({
        message: 'Bạn đã rời nhóm gia đình. Nhóm đã được tự động giải tán vì không còn thành viên nào. Dữ liệu cá nhân của bạn được bảo toàn trọn vẹn.',
        familyDeleted: true,
      });
      return;
    }

    res.status(200).json({
      message: successor
        ? `Bạn đã rời nhóm gia đình thành công. Hệ thống đã tự động chuyển quyền Trưởng nhóm cho "${successor.getDisplayName()}". Dữ liệu cá nhân của bạn được bảo toàn trọn vẹn.`
        : 'Bạn đã rời nhóm gia đình thành công. Dữ liệu cá nhân của bạn được bảo toàn trọn vẹn.',
      familyDeleted: false,
      successorName: successor?.getDisplayName(),
    });
  } catch (error) {
    serverError(res, 'Lỗi khi rời nhóm gia đình.', error);
  }
};

// 11. Sửa tên, quan hệ, ngày sinh của một hồ sơ
export const updateMemberProfile = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const { memberId, displayName, relationship, dateOfBirth } = req.body;
  if (!memberId || !displayName) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã thành viên và tên hiển thị.' });
    return;
  }
  if (dateOfBirth && !isValidBirthDate(dateOfBirth)) {
    res.status(400).json({ message: INVALID_DOB });
    return;
  }

  try {
    const permission = await FamilyMember.checkOperationPermission(userId, memberId);
    if (!permission.allowed) {
      res.status(403).json({ message: permission.reason || 'Bạn không có quyền chỉnh sửa tài khoản này.' });
      return;
    }
    const member = await FamilyMember.updateProfile(memberId, {
      displayName: String(displayName).trim(),
      relationship: relationship === undefined ? undefined : String(relationship || '').trim(),
      dateOfBirth: dateOfBirth === undefined ? undefined : dateOfBirth || null,
    });
    if (!member) {
      res.status(404).json({ message: 'Không tìm thấy thành viên cần chỉnh sửa.' });
      return;
    }
    res.status(200).json({ message: 'Cập nhật thông tin thành viên thành công.', member });
  } catch (error) {
    serverError(res, 'Lỗi khi cập nhật thông tin thành viên.', error);
  }
};

// 12. Tách hồ sơ phụ thuộc thành tài khoản riêng (giữ nguyên lịch sử sức khoẻ)
export const graduateDependentProfile = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const { targetMemberId, account, password, fullName } = req.body;
  if (!targetMemberId || !account || !password) {
    res.status(400).json({ message: 'Vui lòng cung cấp đầy đủ thông tin: ID thành viên, tài khoản đăng nhập và mật khẩu.' });
    return;
  }
  if (String(password).length < 8) {
    res.status(400).json({ message: 'Mật khẩu phải có độ dài ít nhất 8 ký tự.' });
    return;
  }
  const identity = User.parseAccount(account);
  if (!identity) {
    res.status(400).json({ message: INVALID_ACCOUNT });
    return;
  }

  try {
    const member = await FamilyMember.findByIdOrUser(targetMemberId);
    if (!member) {
      res.status(404).json({ message: 'Không tìm thấy hồ sơ thành viên trong hệ thống.' });
      return;
    }
    if (!member.getIsDependent() || member.getUserId()) {
      res.status(400).json({ message: 'Thành viên này đã có tài khoản người dùng độc lập, không thể tách thêm.' });
      return;
    }

    const familyId = member.getFamilyId() || '';
    const { member: requester, isOwner, isDeputy } = await FamilyMember.requester(familyId, userId);
    if (!isOwner && !isDeputy && !member.isManagedBy(userId, requester?.getId())) {
      res.status(403).json({
        message: 'Bạn không có quyền tách tài khoản này. Chỉ Trưởng nhóm, Phó nhóm hoặc Người chăm sóc được phân công mới có thể tạo tài khoản riêng cho thành viên phụ thuộc.',
      });
      return;
    }
    if (await User.isAccountTaken(identity)) {
      res.status(409).json({
        message: 'Email hoặc Số điện thoại này đã được sử dụng cho một tài khoản khác trong hệ thống. Vui lòng chọn tài khoản đăng nhập khác.',
      });
      return;
    }

    const { user, updated } = await withTransaction(async (client) => {
      const user = await User.create(
        { fullName: String(fullName || '').trim() || member.getDisplayName(), ...identity, password, dateOfBirth: member.getDateOfBirth() },
        client
      );
      return { user, updated: await FamilyMember.linkAccount(client, member.getId(), user.getId()) };
    });
    res.status(200).json({
      message: `Tách tài khoản thành công! "${member.getDisplayName()}" hiện đã trở thành thành viên độc lập và có thể đăng nhập bằng ${String(account).trim()} với mật khẩu vừa tạo. Toàn bộ lịch sử sức khỏe đã được bảo lưu nguyên vẹn.`,
      user: { id: user.getId(), fullName: user.getFullName(), account: user.getAccount() },
      member: updated,
    });
  } catch (error) {
    serverError(res, 'Lỗi khi tách tài khoản phụ thuộc.', error);
  }
};

// 13. Đọc mã mời từ ảnh chụp mã QR
export const scanFamilyQRCode = async (req: AuthRequest, res: Response): Promise<void> => {
  const { imageBase64, imageUrl } = req.body;
  if (!imageBase64 && !imageUrl) {
    res.status(400).json({ message: 'Vui lòng cung cấp hình ảnh mã QR cần quét.' });
    return;
  }
  try {
    const { scanQRCodeImage } = await import('../services/ai.service');
    const result = await scanQRCodeImage({ imageBase64, imageUrl });
    if (!result.inviteCode) {
      res.status(422).json({
        message: 'Không nhận diện được mã QR hoặc mã mời hợp lệ trong ảnh. Vui lòng căn chỉnh lại camera để chụp rõ nét hơn.',
      });
      return;
    }
    res.status(200).json({ inviteCode: result.inviteCode, rawPayload: result.rawPayload });
  } catch (error) {
    serverError(res, 'Lỗi khi quét và giải mã mã QR.', error);
  }
};
