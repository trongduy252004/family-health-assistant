import { Response } from 'express';
import crypto from 'crypto';
import { pool } from '../config/db';
import { AuthRequest } from '../middlewares/auth.middleware';

// 1. Tạo gia đình mới (Người tạo mặc định là Trưởng nhóm - Owner)
export const createFamily = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  const { familyName, memberDisplayName, relationship } = req.body;

  if (!familyName || !memberDisplayName) {
    res.status(400).json({ message: 'Vui lòng nhập tên gia đình và tên hiển thị của bạn.' });
    return;
  }

  // Mỗi tài khoản chỉ thuộc một nhóm gia đình tại một thời điểm
  const checkExistingFam = await pool.query(
    'SELECT id, family_id FROM family_members WHERE user_id = $1 AND family_id IS NOT NULL LIMIT 1',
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

    // Nếu người dùng đã có bản ghi cá nhân (family_id IS NULL), cập nhật bản ghi đó để giữ nguyên toàn bộ dữ liệu cá nhân cũ
    const existingPersonal = await client.query(
      'SELECT id FROM family_members WHERE user_id = $1 AND family_id IS NULL LIMIT 1',
      [userId]
    );

    let memberRes: any;
    if (existingPersonal.rows.length > 0) {
      memberRes = await client.query(
        `UPDATE family_members
         SET family_id = $1, display_name = $2, role = 'owner', relationship = $3
         WHERE id = $4
         RETURNING id, family_id, display_name, role, is_dependent, relationship`,
        [newFamily.id, memberDisplayName, relationship || 'Trưởng nhóm', existingPersonal.rows[0].id]
      );
    } else {
      memberRes = await client.query(
        `INSERT INTO family_members (family_id, user_id, display_name, role, is_dependent, managed_by, relationship)
         VALUES ($1, $2, $3, 'owner', FALSE, NULL, $4)
         RETURNING id, family_id, display_name, role, is_dependent, relationship`,
        [newFamily.id, userId, memberDisplayName, relationship || 'Trưởng nhóm']
      );
    }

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
    'SELECT id, family_id FROM family_members WHERE user_id = $1 AND family_id IS NOT NULL LIMIT 1',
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

    // Nếu đã có bản ghi cá nhân (family_id IS NULL), cập nhật bản ghi đó để bảo toàn toàn bộ dữ liệu cá nhân cũ
    const existingPersonal = await pool.query(
      'SELECT id FROM family_members WHERE user_id = $1 AND family_id IS NULL LIMIT 1',
      [userId]
    );

    let memberRes: any;
    if (existingPersonal.rows.length > 0) {
      memberRes = await pool.query(
        `UPDATE family_members
         SET family_id = $1, display_name = $2, role = 'member', relationship = $3
         WHERE id = $4
         RETURNING id, family_id, display_name, role, is_dependent, managed_by, relationship, joined_at`,
        [family.id, displayName, relationship || 'Thành viên', existingPersonal.rows[0].id]
      );
    } else {
      memberRes = await pool.query(
        `INSERT INTO family_members (family_id, user_id, display_name, role, is_dependent, managed_by, relationship)
         VALUES ($1, $2, $3, 'member', FALSE, NULL, $4)
         RETURNING id, family_id, display_name, role, is_dependent, managed_by, relationship, joined_at`,
        [family.id, userId, displayName, relationship || 'Thành viên']
      );
    }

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
        COALESCE(fm_mgr.display_name, u.full_name, 'Trưởng nhóm') AS manager_name
      FROM family_members fm
      JOIN families f ON fm.family_id = f.id
      LEFT JOIN users u ON fm.managed_by = u.id
      LEFT JOIN users u_self ON fm.user_id = u_self.id
      LEFT JOIN family_members fm_mgr ON fm.managed_by = fm_mgr.user_id AND fm_mgr.family_id = fm.family_id
      WHERE fm.family_id IN (
        SELECT family_id FROM family_members WHERE (user_id = $1 OR managed_by = $1) AND family_id IS NOT NULL
      )
      ORDER BY 
        CASE WHEN fm.role = 'owner' THEN 1 WHEN fm.role = 'deputy' THEN 2 ELSE 3 END,
        fm.is_dependent ASC,
        fm.joined_at ASC
    `;
    const result = await pool.query(query, [userId]);

    // Nếu người dùng chưa tham gia nhóm gia đình nào, lấy bản ghi hồ sơ cá nhân độc lập (bảo toàn dữ liệu)
    if (result.rows.length === 0) {
      const personalRes = await pool.query(
        `SELECT 
           NULL AS family_id,
           NULL AS family_name,
           NULL AS invite_code,
           fm.id AS member_id,
           fm.user_id,
           fm.role,
           fm.display_name,
           fm.relationship,
           fm.is_dependent,
           fm.managed_by,
           COALESCE(fm.date_of_birth, u.date_of_birth) AS date_of_birth,
           NULL AS manager_name
         FROM family_members fm
         JOIN users u ON fm.user_id = u.id
         WHERE fm.user_id = $1 AND fm.family_id IS NULL
         LIMIT 1`,
        [userId]
      );
      if (personalRes.rows.length > 0) {
        res.status(200).json({ families: personalRes.rows });
        return;
      }
    }

    res.status(200).json({ families: result.rows });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi lấy danh sách gia đình.', error: (error as Error).message });
  }
};

// 3b. Lấy danh sách toàn bộ thành viên trong nhóm gia đình (Cho Trưởng nhóm & Thành viên)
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
        COALESCE(fm.manager_ids, ARRAY[fm.managed_by]::uuid[]) AS manager_ids,
        fm.relationship,
        fm.joined_at,
        COALESCE(fm.date_of_birth, u.date_of_birth) AS date_of_birth,
        COALESCE(fm_mgr.display_name, u.full_name, 'Trưởng nhóm') AS manager_name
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
  const { familyId, displayName, relationship, dateOfBirth, managerIds } = req.body;

  if (!familyId || !displayName?.trim()) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã gia đình và tên người phụ thuộc.' });
    return;
  }

  try {
    // Bất kỳ thành viên nào thuộc gia đình đều có thể tạo hồ sơ phụ thuộc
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

    // Xử lý danh sách người quản lý được chọn (cho phép 1 hoặc nhiều thành viên có tài khoản)
    let finalManagerIds: string[] = [];
    if (Array.isArray(managerIds) && managerIds.length > 0) {
      const validMgrsRes = await pool.query(
        `SELECT user_id FROM family_members 
         WHERE family_id = $1 AND user_id IS NOT NULL AND is_dependent = FALSE AND (user_id = ANY($2) OR id = ANY($2))`,
        [familyId, managerIds]
      );
      finalManagerIds = validMgrsRes.rows.map((r: any) => r.user_id).filter(Boolean);
    }

    // Mặc định nếu không chọn hoặc rỗng thì người tạo (userId) là người quản lý
    if (finalManagerIds.length === 0 && userId) {
      finalManagerIds = [userId];
    }

    const primaryManagerId = finalManagerIds[0] || userId;

    const result = await pool.query(
      `INSERT INTO family_members (family_id, user_id, display_name, role, is_dependent, managed_by, manager_ids, relationship, date_of_birth)
       VALUES ($1, NULL, $2, 'member', TRUE, $3, $4, $5, $6)
       RETURNING id, family_id, display_name, role, is_dependent, managed_by, manager_ids, relationship, date_of_birth, joined_at`,
      [familyId, displayName.trim(), primaryManagerId, finalManagerIds, relationship?.trim() || 'Người phụ thuộc', validatedDob]
    );

    res.status(201).json({
      message: 'Tạo hồ sơ thành viên phụ thuộc thành công.',
      member: result.rows[0],
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi tạo hồ sơ phụ thuộc.', error: (error as Error).message });
  }
};

// 5. Phân quyền vai trò (Owner chỉ định Phó nhóm / Thành viên)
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
      res.status(403).json({ message: 'Chỉ Trưởng nhóm mới có quyền chỉ định hoặc thay đổi vai trò thành viên.' });
      return;
    }

    await pool.query('UPDATE family_members SET role = $1 WHERE id = $2 AND family_id = $3', [
      newRole,
      targetMemberId,
      familyId,
    ]);

    res.status(200).json({ message: `Cập nhật vai trò thành công: ${newRole === 'deputy' ? 'Phó nhóm' : 'Thành viên'}.` });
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

    const targetRes = await pool.query('SELECT role, user_id, managed_by, manager_ids, is_dependent FROM family_members WHERE id = $1 AND family_id = $2', [
      targetMemberId,
      familyId,
    ]);

    if (targetRes.rows.length === 0) {
      res.status(404).json({ message: 'Không tìm thấy thành viên trong gia đình.' });
      return;
    }

    const target = targetRes.rows[0];

    if (target.role === 'owner') {
      res.status(400).json({ message: 'Tài khoản Trưởng nhóm không thể bị xóa theo cách này.' });
      return;
    }

    const isOwner = requesterRole === 'owner';
    const isDeputy = requesterRole === 'deputy';
    const isManager = target.managed_by === userId || (Array.isArray(target.manager_ids) && target.manager_ids.includes(userId));

    // Trưởng nhóm và Phó nhóm có thể xóa/tách thành viên (Phó nhóm không thể xóa Phó nhóm khác hoặc Trưởng nhóm).
    // Thành viên thường CHỈ có quyền xóa hồ sơ phụ thuộc mà mình được phân công quản lý.
    if (!isOwner && !isDeputy && !(target.is_dependent && isManager)) {
      res.status(403).json({ message: 'Bạn không có quyền xóa thành viên này. Chỉ Trưởng nhóm, Phó nhóm hoặc người quản lý được phân công mới có quyền thực hiện.' });
      return;
    }

    if (isDeputy && !isManager && target.role === 'deputy') {
      res.status(403).json({ message: 'Phó nhóm không có quyền xóa Phó nhóm khác.' });
      return;
    }

    // Bảo toàn dữ liệu y tế: Nếu là người phụ thuộc thì xóa bản ghi, nếu là tài khoản người dùng độc lập thì chỉ tách khỏi gia đình (family_id = NULL)
    if (target.is_dependent) {
      await pool.query('DELETE FROM family_members WHERE id = $1', [targetMemberId]);
    } else {
      await pool.query(
        `UPDATE family_members SET family_id = NULL, role = 'member', relationship = 'Bản thân' WHERE id = $1`,
        [targetMemberId]
      );
    }

    res.status(200).json({ message: 'Đã xóa thành viên ra khỏi nhóm gia đình. Dữ liệu cá nhân của thành viên được bảo toàn.' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi xóa thành viên.', error: (error as Error).message });
  }
};

// 7. Chuyển nhượng quyền Trưởng nhóm (Transfer Ownership)
export const transferOwner = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  const { familyId, targetMemberId } = req.body;

  try {
    const ownerRes = await pool.query(
      'SELECT id FROM family_members WHERE family_id = $1 AND user_id = $2 AND role = \'owner\'',
      [familyId, userId]
    );

    if (ownerRes.rows.length === 0) {
      res.status(403).json({ message: 'Chỉ Trưởng nhóm mới có quyền chuyển nhượng quyền quản lý nhóm.' });
      return;
    }

    const currentOwnerMemberId = ownerRes.rows[0].id;

    await pool.query('UPDATE family_members SET role = \'member\' WHERE id = $1', [currentOwnerMemberId]);
    await pool.query('UPDATE family_members SET role = \'owner\' WHERE id = $2', [targetMemberId]);

    res.status(200).json({ message: 'Chuyển nhượng quyền Trưởng nhóm thành công.' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi chuyển nhượng quyền trưởng nhóm.', error: (error as Error).message });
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

  if (!familyId) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã nhóm gia đình.' });
    return;
  }

  try {
    const ownerRes = await pool.query(
      'SELECT id FROM family_members WHERE family_id = $1 AND user_id = $2 AND role = \'owner\'',
      [familyId, userId]
    );

    if (ownerRes.rows.length === 0) {
      res.status(403).json({ message: 'Chỉ Trưởng nhóm mới có quyền giải tán nhóm gia đình.' });
      return;
    }

    // Bảo toàn 100% dữ liệu y tế của tất cả thành viên:
    // Cập nhật family_id = NULL trước khi xóa nhóm để PostgreSQL ON DELETE CASCADE không xóa dữ liệu bảng con
    await pool.query(
      `UPDATE family_members 
       SET family_id = NULL, 
           role = 'member', 
           relationship = CASE WHEN is_dependent THEN relationship ELSE 'Bản thân' END 
       WHERE family_id = $1`,
      [familyId]
    );

    await pool.query('DELETE FROM families WHERE id = $1', [familyId]);

    res.status(200).json({ 
      message: 'Đã giải tán nhóm gia đình thành công. Toàn bộ dữ liệu cá nhân của các thành viên được bảo toàn nguyên vẹn.',
      familyDeleted: true 
    });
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

// 10. Rời nhóm gia đình (Tự động phân quyền ưu tiên Phó nhóm -> Thành viên; Hủy nhóm nếu là thành viên cuối; Bảo toàn dữ liệu y tế)
export const leaveFamily = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  const { familyId, successorMemberId } = req.body;

  if (!familyId) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã nhóm gia đình.' });
    return;
  }

  try {
    const memberRes = await pool.query(
      'SELECT id, role, display_name, is_dependent FROM family_members WHERE family_id = $1 AND user_id = $2',
      [familyId, userId]
    );

    if (memberRes.rows.length === 0) {
      res.status(404).json({ message: 'Bạn không phải là thành viên của nhóm gia đình này.' });
      return;
    }

    const member = memberRes.rows[0];

    // Lấy danh sách các thành viên độc lập khác trong nhóm (có tài khoản riêng, không phải người phụ thuộc)
    // Thứ tự ưu tiên chuyển quyền: Phó nhóm (deputy) -> Thành viên (member), người tham gia trước ưu tiên trước (joined_at ASC)
    const otherMembersRes = await pool.query(
      `SELECT id, user_id, role, display_name, joined_at 
       FROM family_members 
       WHERE family_id = $1 AND id != $2 AND is_dependent = FALSE AND user_id IS NOT NULL
       ORDER BY 
         CASE WHEN role = 'deputy' THEN 1 WHEN role = 'member' THEN 2 ELSE 3 END,
         joined_at ASC`,
      [familyId, member.id]
    );

    const otherMembers = otherMembersRes.rows;
    let successor: any = null;

    // 1. NẾU LÀ CHỦ HỘ:
    if (member.role === 'owner') {
      if (otherMembers.length === 0) {
        // Trường hợp là thành viên độc lập cuối cùng:
        // Giải tán / Hủy nhóm gia đình hoàn toàn
        // Bảo toàn dữ liệu y tế: cập nhật family_id = NULL trước khi xóa gia đình
        await pool.query(
          `UPDATE family_members 
           SET family_id = NULL, 
               role = 'member', 
               relationship = CASE WHEN is_dependent THEN relationship ELSE 'Bản thân' END 
           WHERE family_id = $1`,
          [familyId]
        );
        await pool.query('DELETE FROM families WHERE id = $1', [familyId]);

        res.status(200).json({
          message: 'Bạn là thành viên cuối cùng rời nhóm. Nhóm gia đình đã được giải tán tự động. Toàn bộ dữ liệu cá nhân của bạn được bảo toàn trọn vẹn.',
          familyDeleted: true,
        });
        return;
      }

      // Có thành viên khác để kế vị:
      if (successorMemberId) {
        successor = otherMembers.find((m) => m.id === successorMemberId);
      }
      // Nếu không chỉ định hoặc không tìm thấy, hệ thống TỰ ĐỘNG PHÂN QUYỀN theo thứ tự ưu tiên (Phó nhóm -> Thành viên)
      if (!successor) {
        successor = otherMembers[0];
      }

      // Thăng cấp người kế nhiệm lên làm Trưởng nhóm mới
      await pool.query(
        `UPDATE family_members SET role = 'owner', relationship = 'Trưởng nhóm' WHERE id = $1`,
        [successor.id]
      );
      if (successor.user_id) {
        await pool.query(`UPDATE families SET created_by = $1 WHERE id = $2`, [successor.user_id, familyId]);
        // Chuyển quyền chăm sóc người phụ thuộc từ trưởng nhóm cũ sang trưởng nhóm mới
        await pool.query(
          `UPDATE family_members SET managed_by = $1 WHERE family_id = $2 AND managed_by = $3`,
          [successor.user_id, familyId, userId]
        );
      }
    } else {
      // 2. NẾU LÀ PHÓ NHÓM HOẶC THÀNH VIÊN THƯỜNG:
      // Chuyển người phụ thuộc do user này chăm sóc sang cho Trưởng nhóm hiện tại
      const ownerRes = await pool.query(
        `SELECT user_id FROM family_members WHERE family_id = $1 AND role = 'owner' LIMIT 1`,
        [familyId]
      );
      if (ownerRes.rows.length > 0 && ownerRes.rows[0].user_id) {
        await pool.query(
          `UPDATE family_members SET managed_by = $1 WHERE family_id = $2 AND managed_by = $3`,
          [ownerRes.rows[0].user_id, familyId, userId]
        );
      }
    }

    // 3. TÁCH THÀNH VIÊN RỜI NHÓM:
    // Cập nhật family_id = NULL để bảo toàn 100% dữ liệu y tế (vital_signs, medical_records, vaccine_schedules)
    await pool.query(
      `UPDATE family_members 
       SET family_id = NULL, role = 'member', relationship = 'Bản thân' 
       WHERE id = $1`,
      [member.id]
    );

    // 4. KIỂM TRA LẠI: NẾU TRONG NHÓM KHÔNG CÒN THÀNH VIÊN ĐỘC LẬP NÀO THÌ TỰ ĐỘNG HỦY NHÓM
    const remainingCountRes = await pool.query(
      `SELECT COUNT(*) as count FROM family_members WHERE family_id = $1 AND is_dependent = FALSE AND user_id IS NOT NULL`,
      [familyId]
    );
    const remainingCount = parseInt(remainingCountRes.rows[0].count, 10);
    if (remainingCount === 0) {
      await pool.query(
        `UPDATE family_members SET family_id = NULL WHERE family_id = $1`,
        [familyId]
      );
      await pool.query('DELETE FROM families WHERE id = $1', [familyId]);

      res.status(200).json({
        message: 'Bạn đã rời nhóm gia đình. Nhóm đã được tự động giải tán vì không còn thành viên nào. Dữ liệu cá nhân của bạn được bảo toàn trọn vẹn.',
        familyDeleted: true,
      });
      return;
    }

    res.status(200).json({
      message: successor
        ? `Bạn đã rời nhóm gia đình thành công. Hệ thống đã tự động chuyển quyền Trưởng nhóm cho "${successor.display_name}". Dữ liệu cá nhân của bạn được bảo toàn trọn vẹn.`
        : 'Bạn đã rời nhóm gia đình thành công. Dữ liệu cá nhân của bạn được bảo toàn trọn vẹn.',
      familyDeleted: false,
      successorName: successor?.display_name,
    });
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
    const isManager = member.managed_by === userId || (Array.isArray(member.manager_ids) && member.manager_ids.includes(userId));
    const canManage = requesterRole === 'owner' || requesterRole === 'deputy' || isSelf || (member.is_dependent && isManager);

    if (!canManage) {
      res.status(403).json({ message: 'Bạn không có quyền chỉnh sửa tài khoản này. Chỉ Trưởng nhóm, Phó nhóm, tài khoản của bản thân hoặc người quản lý được phân công mới có quyền sửa.' });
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