import { Response } from 'express';
import crypto from 'crypto';
import { pool } from '../config/db';
import { AuthRequest } from '../middlewares/auth.middleware';

// 1. Tạo gia đình mới (Người tạo mặc định là Chủ hộ - Owner)
export const createFamily = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  const { familyName, memberDisplayName, relationship } = req.body;

  if (!familyName || !memberDisplayName) {
    res.status(400).json({ message: 'Vui lòng nhập tên gia đình và tên hiển thị của bạn.' });
    return;
  }

  // Mỗi tài khoản chỉ thuộc một nhóm gia đình tại một thời điểm
  const checkExistingFam = await pool.query(
    'SELECT id, family_id FROM family_members WHERE user_id = $1 LIMIT 1',
    [userId]
  );
  if (checkExistingFam.rows.length > 0) {
    res.status(400).json({
      message: 'Bạn đã tham gia một nhóm gia đình rồi. Mỗi tài khoản chỉ thuộc một nhóm gia đình tại một thời điểm. Vui lòng rời nhóm hiện tại trước khi tạo nhóm mới.',
    });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const inviteCode = crypto.randomBytes(3).toString('hex').toUpperCase();

    const familyRes = await client.query(
      `INSERT INTO families (name, invite_code, created_by)
       VALUES ($1, $2, $3)
       RETURNING id, name, invite_code, created_at`,
      [familyName, inviteCode, userId]
    );
    const newFamily = familyRes.rows[0];

    const memberRes = await client.query(
      `INSERT INTO family_members (family_id, user_id, display_name, role, is_dependent, managed_by, relationship)
       VALUES ($1, $2, $3, 'owner', FALSE, NULL, $4)
       RETURNING id, family_id, display_name, role, is_dependent, relationship`,
      [newFamily.id, userId, memberDisplayName, relationship || 'Chủ hộ']
    );

    await client.query('COMMIT');

    const membership = {
      ...memberRes.rows[0],
      member_id: memberRes.rows[0].id,
      family_id: newFamily.id,
      family_name: newFamily.name,
      role: 'owner',
    };

    res.status(201).json({
      message: 'Tạo không gian gia đình thành công.',
      family: newFamily,
      membership,
    });
  } catch (error) {
    await client.query('ROLLBACK');
    res.status(500).json({ message: 'Lỗi khi tạo gia đình.', error: (error as Error).message });
  } finally {
    client.release();
  }
};

// 2. Gia nhập gia đình bằng mã mời / QR Code
export const joinFamilyByCode = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  const { inviteCode, displayName, relationship } = req.body;

  if (!inviteCode || !displayName) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã mời và tên hiển thị.' });
    return;
  }

  // Mỗi tài khoản chỉ thuộc một nhóm gia đình tại một thời điểm
  const checkExistingFam = await pool.query(
    'SELECT id, family_id FROM family_members WHERE user_id = $1 LIMIT 1',
    [userId]
  );
  if (checkExistingFam.rows.length > 0) {
    res.status(400).json({
      message: 'Bạn đã tham gia một nhóm gia đình rồi. Mỗi tài khoản chỉ thuộc một nhóm gia đình tại một thời điểm. Vui lòng rời nhóm hiện tại trước khi tham gia nhóm mới.',
    });
    return;
  }

  try {
    const familyRes = await pool.query('SELECT id, name, invite_code FROM families WHERE invite_code = $1', [
      inviteCode.trim().toUpperCase(),
    ]);

    if (familyRes.rows.length === 0) {
      res.status(404).json({ message: 'Mã mời gia đình không tồn tại hoặc không chính xác.' });
      return;
    }

    const family = familyRes.rows[0];

    const checkMember = await pool.query(
      'SELECT id FROM family_members WHERE family_id = $1 AND user_id = $2',
      [family.id, userId]
    );

    if (checkMember.rows.length > 0) {
      res.status(409).json({ message: 'Bạn đã là thành viên của gia đình này rồi.' });
      return;
    }

    const memberRes = await pool.query(
      `INSERT INTO family_members (family_id, user_id, display_name, role, is_dependent, managed_by, relationship)
       VALUES ($1, $2, $3, 'member', FALSE, NULL, $4)
       RETURNING id, family_id, display_name, role, is_dependent, managed_by, relationship, joined_at`,
      [family.id, userId, displayName, relationship || 'Thành viên']
    );

    const membership = {
      ...memberRes.rows[0],
      member_id: memberRes.rows[0].id,
      family_id: family.id,
      family_name: family.name,
      invite_code: family.invite_code,
      role: 'member',
    };

    res.status(200).json({
      message: `Tham gia gia đình ${family.name} thành công với tư cách Thành viên.`,
      family,
      membership,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi gia nhập gia đình.', error: (error as Error).message });
  }
};

// 3. Lấy danh sách thành viên và các nhóm gia đình của tài khoản
export const getMyFamilies = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;

  try {
    const query = `
      SELECT 
        f.id AS family_id,
        f.name AS family_name,
        f.invite_code,
        fm.id AS member_id,
        fm.user_id,
        fm.role,
        fm.display_name,
        fm.relationship,
        fm.is_dependent,
        fm.managed_by,
        COALESCE(fm.date_of_birth, u_self.date_of_birth) AS date_of_birth,
        COALESCE(fm_mgr.display_name, u.full_name, 'Chủ hộ') AS manager_name
      FROM family_members fm
      JOIN families f ON fm.family_id = f.id
      LEFT JOIN users u ON fm.managed_by = u.id
      LEFT JOIN users u_self ON fm.user_id = u_self.id
      LEFT JOIN family_members fm_mgr ON fm.managed_by = fm_mgr.user_id AND fm_mgr.family_id = fm.family_id
      WHERE fm.family_id IN (
        SELECT family_id FROM family_members WHERE user_id = $1 OR managed_by = $1
      )
      ORDER BY 
        CASE WHEN fm.role = 'owner' THEN 1 WHEN fm.role = 'deputy' THEN 2 ELSE 3 END,
        fm.is_dependent ASC,
        fm.joined_at ASC
    `;
    const result = await pool.query(query, [userId]);
    res.status(200).json({ families: result.rows });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi lấy danh sách gia đình.', error: (error as Error).message });
  }
};

// 3b. Lấy danh sách toàn bộ thành viên trong nhóm gia đình (Cho Chủ hộ & Thành viên)
export const getFamilyMembers = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  const { familyId } = req.params;

  if (!familyId) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã nhóm gia đình.' });
    return;
  }

  try {
    // Kiểm tra người yêu cầu có thuộc gia đình không
    const checkMembership = await pool.query(
      'SELECT role FROM family_members WHERE family_id = $1 AND (user_id = $2 OR managed_by = $2)',
      [familyId, userId]
    );

    if (checkMembership.rows.length === 0) {
      res.status(403).json({ message: 'Bạn không có quyền xem thông tin gia đình này.' });
      return;
    }

    const membersRes = await pool.query(
      `SELECT 
        fm.id AS member_id,
        fm.family_id,
        fm.user_id,
        fm.display_name,
        fm.role,
        fm.is_dependent,
        fm.managed_by,
        fm.relationship,
        fm.joined_at,
        COALESCE(fm.date_of_birth, u.date_of_birth) AS date_of_birth,
        COALESCE(fm_mgr.display_name, u.full_name, 'Chủ hộ') AS manager_name
       FROM family_members fm
       LEFT JOIN users u ON fm.user_id = u.id
       LEFT JOIN family_members fm_mgr ON fm.managed_by = fm_mgr.user_id AND fm_mgr.family_id = fm.family_id
       WHERE fm.family_id = $1
       ORDER BY 
         CASE WHEN fm.role = 'owner' THEN 1 WHEN fm.role = 'deputy' THEN 2 ELSE 3 END,
         fm.is_dependent ASC,
         fm.joined_at ASC`,
      [familyId]
    );

    res.status(200).json({ members: membersRes.rows });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi lấy danh sách thành viên gia đình.', error: (error as Error).message });
  }
};

// 4. Tạo hồ sơ người phụ thuộc (Trẻ nhỏ, người lớn tuổi - Không có ứng dụng độc lập)
export const createDependentProfile = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  const { familyId, displayName, relationship, dateOfBirth } = req.body;

  if (!familyId || !displayName) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã gia đình và tên người phụ thuộc.' });
    return;
  }

  try {
    // Bất kỳ thành viên nào (Chủ hộ, Phó chủ hộ, hoặc Thành viên độc lập) thuộc gia đình đều có thể tạo hồ sơ phụ thuộc do mình chịu trách nhiệm quản lý
    const checkRole = await pool.query(
      `SELECT role FROM family_members WHERE family_id = $1 AND user_id = $2`,
      [familyId, userId]
    );

    if (checkRole.rows.length === 0) {
      res.status(403).json({ message: 'Bạn phải là thành viên gia đình để thêm hồ sơ phụ thuộc.' });
      return;
    }

    // Validate dateOfBirth nếu có
    let validatedDob: string | null = null;
    if (dateOfBirth) {
      const dob = new Date(dateOfBirth);
      if (!isNaN(dob.getTime()) && dob <= new Date()) {
        validatedDob = dateOfBirth;
      }
    }

    const result = await pool.query(
      `INSERT INTO family_members (family_id, user_id, display_name, role, is_dependent, managed_by, relationship, date_of_birth)
       VALUES ($1, NULL, $2, 'member', TRUE, $3, $4, $5)
       RETURNING id, family_id, display_name, role, is_dependent, managed_by, relationship, date_of_birth, joined_at`,
      [familyId, displayName.trim(), userId, relationship?.trim() || 'Thành viên phụ thuộc', validatedDob]
    );

    res.status(201).json({
      message: 'Tạo hồ sơ thành viên phụ thuộc thành công.',
      member: result.rows[0],
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi tạo hồ sơ phụ thuộc.', error: (error as Error).message });
  }
};

// 5. Phân quyền vai trò (Owner chỉ định Phó chủ hộ / Thành viên)
export const assignRole = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  const { familyId, targetMemberId, newRole } = req.body;

  if (!familyId || !targetMemberId || !['deputy', 'member'].includes(newRole)) {
    res.status(400).json({ message: 'Vui lòng chọn thành viên và vai trò hợp lệ (deputy/member).' });
    return;
  }

  try {
    const checkOwner = await pool.query(
      'SELECT role FROM family_members WHERE family_id = $1 AND user_id = $2',
      [familyId, userId]
    );

    if (checkOwner.rows.length === 0 || checkOwner.rows[0].role !== 'owner') {
      res.status(403).json({ message: 'Chỉ Chủ hộ mới có quyền chỉ định hoặc thay đổi vai trò thành viên.' });
      return;
    }

    await pool.query('UPDATE family_members SET role = $1 WHERE id = $2 AND family_id = $3', [
      newRole,
      targetMemberId,
      familyId,
    ]);

    res.status(200).json({ message: `Cập nhật vai trò thành công: ${newRole === 'deputy' ? 'Phó chủ hộ' : 'Thành viên'}.` });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi phân quyền thành viên.', error: (error as Error).message });
  }
};

// 6. Xóa thành viên khỏi nhóm gia đình (Owner có toàn quyền, Manager xóa phụ thuộc của mình)
export const removeMember = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  const { familyId, targetMemberId } = req.body;

  try {
    const requesterRes = await pool.query(
      'SELECT role FROM family_members WHERE family_id = $1 AND user_id = $2',
      [familyId, userId]
    );

    const requesterRole = requesterRes.rows[0]?.role;

    const targetRes = await pool.query('SELECT role, user_id, managed_by, is_dependent FROM family_members WHERE id = $1 AND family_id = $2', [
      targetMemberId,
      familyId,
    ]);

    if (targetRes.rows.length === 0) {
      res.status(404).json({ message: 'Không tìm thấy thành viên trong gia đình.' });
      return;
    }

    const target = targetRes.rows[0];

    if (target.role === 'owner') {
      res.status(400).json({ message: 'Tài khoản Chủ hộ không thể bị xóa theo cách này.' });
      return;
    }

    const isOwner = requesterRole === 'owner';
    const isManager = target.managed_by === userId;
    const isDeputy = requesterRole === 'deputy';

    if (!isOwner && !isManager && !isDeputy) {
      res.status(403).json({ message: 'Bạn không có quyền xóa thành viên này khỏi gia đình.' });
      return;
    }

    if (isDeputy && !isManager && target.role === 'deputy') {
      res.status(403).json({ message: 'Phó chủ hộ không có quyền xóa Phó chủ hộ khác.' });
      return;
    }

    await pool.query('DELETE FROM family_members WHERE id = $1', [targetMemberId]);

    res.status(200).json({ message: 'Đã xóa thành viên ra khỏi nhóm gia đình.' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi xóa thành viên.', error: (error as Error).message });
  }
};

// 7. Chuyển nhượng quyền Chủ hộ (Transfer Ownership)
export const transferOwner = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  const { familyId, targetMemberId } = req.body;

  try {
    const ownerRes = await pool.query(
      'SELECT id FROM family_members WHERE family_id = $1 AND user_id = $2 AND role = \'owner\'',
      [familyId, userId]
    );

    if (ownerRes.rows.length === 0) {
      res.status(403).json({ message: 'Chỉ Chủ hộ mới có quyền chuyển nhượng quyền quản lý nhóm.' });
      return;
    }

    const currentOwnerMemberId = ownerRes.rows[0].id;

    await pool.query('UPDATE family_members SET role = \'member\' WHERE id = $1', [currentOwnerMemberId]);
    await pool.query('UPDATE family_members SET role = \'owner\' WHERE id = $2', [targetMemberId]);

    res.status(200).json({ message: 'Chuyển nhượng quyền Chủ hộ thành công.' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi chuyển nhượng quyền chủ hộ.', error: (error as Error).message });
  }
};

// 7b. Thay đổi người chăm sóc chính của Thành viên phụ thuộc
export const transferDependentManager = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  const { familyId, targetMemberId, newManagerUserId } = req.body;

  if (!familyId || !targetMemberId || !newManagerUserId) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã gia đình, mã thành viên phụ thuộc và người chăm sóc mới.' });
    return;
  }

  try {
    const requesterRes = await pool.query(
      'SELECT role FROM family_members WHERE family_id = $1 AND user_id = $2',
      [familyId, userId]
    );
    const requesterRole = requesterRes.rows[0]?.role;

    const targetRes = await pool.query(
      'SELECT is_dependent, managed_by, display_name FROM family_members WHERE id = $1 AND family_id = $2',
      [targetMemberId, familyId]
    );

    if (targetRes.rows.length === 0) {
      res.status(404).json({ message: 'Không tìm thấy thành viên phụ thuộc.' });
      return;
    }

    const target = targetRes.rows[0];
    if (!target.is_dependent) {
      res.status(400).json({ message: 'Chức năng chuyển quyền chăm sóc chỉ áp dụng cho thành viên phụ thuộc.' });
      return;
    }

    const isOwner = requesterRole === 'owner';
    const isDeputy = requesterRole === 'deputy';
    const isCurrentManager = target.managed_by === userId;

    if (!isOwner && !isDeputy && !isCurrentManager) {
      res.status(403).json({ message: 'Bạn không có quyền chuyển đổi người chăm sóc thành viên này.' });
      return;
    }

    // Tìm user_id của người chăm sóc mới trong cùng gia đình
    const newManagerRes = await pool.query(
      'SELECT user_id FROM family_members WHERE family_id = $1 AND (user_id = $2 OR id = $2) AND is_dependent = FALSE',
      [familyId, newManagerUserId]
    );

    if (newManagerRes.rows.length === 0 || !newManagerRes.rows[0].user_id) {
      res.status(400).json({ message: 'Người chăm sóc mới phải là một thành viên sử dụng app độc lập trong gia đình.' });
      return;
    }

    const targetNewManagerUserId = newManagerRes.rows[0].user_id;

    await pool.query(
      'UPDATE family_members SET managed_by = $1 WHERE id = $2 AND family_id = $3',
      [targetNewManagerUserId, targetMemberId, familyId]
    );

    res.status(200).json({ message: `Đã chuyển quyền chăm sóc chính của thành viên phụ thuộc thành công.` });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi chuyển quyền chăm sóc thành viên phụ thuộc.', error: (error as Error).message });
  }
};

// 8. Giải tán nhóm gia đình (Dissolve Family - Owner Only)
export const dissolveFamily = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  const { familyId } = req.body;

  try {
    const ownerRes = await pool.query(
      'SELECT id FROM family_members WHERE family_id = $1 AND user_id = $2 AND role = \'owner\'',
      [familyId, userId]
    );

    if (ownerRes.rows.length === 0) {
      res.status(403).json({ message: 'Chỉ Chủ hộ mới có quyền giải tán nhóm gia đình.' });
      return;
    }

    await pool.query('DELETE FROM family_members WHERE family_id = $1', [familyId]);
    await pool.query('DELETE FROM families WHERE id = $1', [familyId]);

    res.status(200).json({ message: 'Đã giải tán nhóm gia đình thành công.' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi giải tán nhóm gia đình.', error: (error as Error).message });
  }
};

// 9. Lấy dữ liệu Mã QR nhóm gia đình
export const getFamilyQRCode = async (req: AuthRequest, res: Response): Promise<void> => {
  const { familyId } = req.params;

  try {
    const famRes = await pool.query('SELECT id, name, invite_code FROM families WHERE id = $1', [familyId]);

    if (famRes.rows.length === 0) {
      res.status(404).json({ message: 'Không tìm thấy thông tin nhóm gia đình.' });
      return;
    }

    const family = famRes.rows[0];
    const qrPayload = JSON.stringify({
      type: 'FAMILY_INVITE',
      familyId: family.id,
      familyName: family.name,
      inviteCode: family.invite_code,
    });

    res.status(200).json({
      family,
      inviteCode: family.invite_code,
      qrPayload,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi tạo mã QR.', error: (error as Error).message });
  }
};

// 10. Rời nhóm gia đình (Function 13 - Rời nhóm)
export const leaveFamily = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  const { familyId } = req.body;

  if (!familyId) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã nhóm gia đình.' });
    return;
  }

  try {
    const memberRes = await pool.query(
      'SELECT id, role FROM family_members WHERE family_id = $1 AND user_id = $2',
      [familyId, userId]
    );

    if (memberRes.rows.length === 0) {
      res.status(404).json({ message: 'Bạn không phải là thành viên của nhóm gia đình này.' });
      return;
    }

    const member = memberRes.rows[0];

    // Kiểm tra nếu là Chủ hộ
    if (member.role === 'owner') {
      const otherMembers = await pool.query(
        'SELECT id FROM family_members WHERE family_id = $1 AND user_id IS NOT NULL AND user_id != $2',
        [familyId, userId]
      );

      if (otherMembers.rows.length > 0) {
        res.status(400).json({
          message: 'Chủ hộ cần chuyển nhượng quyền Chủ hộ cho một thành viên khác trước khi rời nhóm, hoặc chọn Giải tán nhóm.',
        });
        return;
      }

      // Nếu là thành viên duy nhất, rời nhóm đồng nghĩa giải tán nhóm
      await pool.query('DELETE FROM family_members WHERE family_id = $1', [familyId]);
      await pool.query('DELETE FROM families WHERE id = $1', [familyId]);
      res.status(200).json({ message: 'Bạn đã rời và giải tán nhóm gia đình thành công.' });
      return;
    }

    // Nếu là thành viên thông thường hoặc phó chủ hộ: xóa bản ghi thành viên
    await pool.query('DELETE FROM family_members WHERE id = $1', [member.id]);
    res.status(200).json({ message: 'Rời nhóm gia đình thành công.' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi rời nhóm gia đình.', error: (error as Error).message });
  }
};

// 11. Chỉnh sửa thông tin thành viên / người phụ thuộc
export const updateMemberProfile = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  const { memberId, displayName, relationship, dateOfBirth } = req.body;

  if (!memberId || !displayName) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã thành viên và tên hiển thị.' });
    return;
  }

  try {
    const checkMember = await pool.query(
      `SELECT fm.*, f.name as family_name FROM family_members fm
       JOIN families f ON fm.family_id = f.id
       WHERE fm.id = $1`,
      [memberId]
    );

    if (checkMember.rows.length === 0) {
      res.status(404).json({ message: 'Không tìm thấy thành viên cần chỉnh sửa.' });
      return;
    }

    const member = checkMember.rows[0];
    const familyId = member.family_id;

    // Kiểm tra quyền của người đang gọi API
    const requesterRes = await pool.query(
      `SELECT role FROM family_members WHERE family_id = $1 AND user_id = $2`,
      [familyId, userId]
    );

    const requesterRole = requesterRes.rows[0]?.role;
    const isSelf = member.user_id === userId;
    const isManager = member.managed_by === userId;
    const canManage = requesterRole === 'owner' || requesterRole === 'deputy' || isSelf || isManager;

    if (!canManage) {
      res.status(403).json({ message: 'Chỉ Chủ hộ, Phó chủ hộ hoặc người quản lý mới có quyền chỉnh sửa thông tin này.' });
      return;
    }

    // Validate dateOfBirth nếu có
    let validatedDob: string | null | undefined = undefined;
    if (dateOfBirth !== undefined) {
      if (dateOfBirth === null || dateOfBirth === '') {
        validatedDob = null;
      } else {
        const dob = new Date(dateOfBirth);
        if (!isNaN(dob.getTime()) && dob <= new Date()) {
          validatedDob = dateOfBirth;
        } else {
          res.status(400).json({ message: 'Ngày sinh không hợp lệ hoặc là ngày trong tương lai.' });
          return;
        }
      }
    }

    // Cập nhật các trường — chỉ cập nhật date_of_birth nếu được cung cấp
    let updated;
    if (validatedDob !== undefined) {
      updated = await pool.query(
        `UPDATE family_members
         SET display_name = $1, relationship = $2, date_of_birth = $3
         WHERE id = $4
         RETURNING id, family_id, user_id, display_name, role, is_dependent, relationship, date_of_birth`,
        [displayName.trim(), relationship?.trim() || 'Thành viên', validatedDob, memberId]
      );
      // Tự động đồng bộ sang users.date_of_birth nếu thành viên gắn với tài khoản user
      const linkedUserId = updated.rows[0]?.user_id;
      if (linkedUserId) {
        await pool.query(
          `UPDATE users SET date_of_birth = $1 WHERE id = $2`,
          [validatedDob, linkedUserId]
        );
      }
    } else {
      updated = await pool.query(
        `UPDATE family_members
         SET display_name = $1, relationship = $2
         WHERE id = $3
         RETURNING id, family_id, user_id, display_name, role, is_dependent, relationship, date_of_birth`,
        [displayName.trim(), relationship?.trim() || 'Thành viên', memberId]
      );
    }

    res.status(200).json({
      message: 'Cập nhật thông tin thành viên thành công.',
      member: updated.rows[0],
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi cập nhật thông tin thành viên.', error: (error as Error).message });
  }
};