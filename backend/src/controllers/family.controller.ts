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

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Sinh mã mời gia đình ngẫu nhiên 6 ký tự viết hoa (ví dụ: FH89AB)
    const inviteCode = crypto.randomBytes(3).toString('hex').toUpperCase();

    // Tạo bản ghi gia đình
    const familyRes = await client.query(
      `INSERT INTO families (name, invite_code, created_by)
       VALUES ($1, $2, $3)
       RETURNING id, name, invite_code, created_at`,
      [familyName, inviteCode, userId]
    );
    const newFamily = familyRes.rows[0];

    // Thêm người tạo vào bảng family_members với quyền 'owner'
    const memberRes = await client.query(
      `INSERT INTO family_members (family_id, user_id, display_name, role, is_dependent, relationship)
       VALUES ($1, $2, $3, 'owner', FALSE, $4)
       RETURNING id, display_name, role, is_dependent, relationship`,
      [newFamily.id, userId, memberDisplayName, relationship || 'Chủ hộ']
    );

    await client.query('COMMIT');

    res.status(201).json({
      message: 'Tạo không gian gia đình thành công.',
      family: newFamily,
      membership: memberRes.rows[0],
    });
  } catch (error) {
    await client.query('ROLLBACK');
    res.status(500).json({ message: 'Lỗi khi tạo gia đình.', error: (error as Error).message });
  } finally {
    client.release();
  }
};

// 2. Gia nhập gia đình bằng mã mời (Mặc định quyền Thành viên - Member)
export const joinFamilyByCode = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  const { inviteCode, displayName, relationship } = req.body;

  if (!inviteCode || !displayName) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã mời và tên hiển thị.' });
    return;
  }

  try {
    const familyRes = await pool.query('SELECT id, name FROM families WHERE invite_code = $1', [
      inviteCode.trim().toUpperCase(),
    ]);

    if (familyRes.rows.length === 0) {
      res.status(404).json({ message: 'Mã mời gia đình không tồn tại hoặc không chính xác.' });
      return;
    }

    const family = familyRes.rows[0];

    // Kiểm tra tài khoản đã tham gia gia đình này chưa
    const checkMember = await pool.query(
      'SELECT id FROM family_members WHERE family_id = $1 AND user_id = $2',
      [family.id, userId]
    );

    if (checkMember.rows.length > 0) {
      res.status(409).json({ message: 'Bạn đã là thành viên của gia đình này rồi.' });
      return;
    }

    const memberRes = await pool.query(
      `INSERT INTO family_members (family_id, user_id, display_name, role, is_dependent, relationship)
       VALUES ($1, $2, $3, 'member', FALSE, $4)
       RETURNING id, display_name, role, is_dependent, relationship, joined_at`,
      [family.id, userId, displayName, relationship || 'Thành viên']
    );

    res.status(200).json({
      message: `Tham gia gia đình ${family.name} thành công.`,
      family,
      membership: memberRes.rows[0],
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
        fm.role,
        fm.display_name,
        fm.relationship
      FROM family_members fm
      JOIN families f ON fm.family_id = f.id
      WHERE fm.user_id = $1
    `;
    let result = await pool.query(query, [userId]);

    if (result.rows.length === 0) {
      const userRes = await pool.query('SELECT full_name FROM users WHERE id = $1', [userId]);
      const fullName = userRes.rows[0]?.full_name || 'Tài khoản mới';
      const inviteCode = crypto.randomBytes(3).toString('hex').toUpperCase();
      const newFam = await pool.query(
        `INSERT INTO families (name, invite_code, created_by)
         VALUES ($1, $2, $3)
         RETURNING id, name, invite_code`,
        [`Gia đình ${fullName}`, inviteCode, userId]
      );
      await pool.query(
        `INSERT INTO family_members (family_id, user_id, display_name, role, is_dependent, relationship)
         VALUES ($1, $2, $3, 'owner', FALSE, 'Chủ hộ')`,
        [newFam.rows[0].id, userId, fullName]
      );
      result = await pool.query(query, [userId]);
    }

    res.status(200).json({ families: result.rows });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi lấy danh sách gia đình.', error: (error as Error).message });
  }
};

// 4. Tạo hồ sơ người phụ thuộc (Trẻ nhỏ, người lớn tuổi - Không cần tài khoản riêng)
export const createDependentProfile = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  const { familyId, displayName, relationship } = req.body;

  if (!familyId || !displayName) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã gia đình và tên người phụ thuộc.' });
    return;
  }

  try {
    // Chỉ Owner hoặc Deputy mới có quyền thêm hồ sơ người phụ thuộc
    const checkRole = await pool.query(
      `SELECT role FROM family_members WHERE family_id = $1 AND user_id = $2`,
      [familyId, userId]
    );

    if (checkRole.rows.length === 0 || checkRole.rows[0].role === 'member') {
      res.status(403).json({ message: 'Chỉ Chủ hộ hoặc Phó chủ hộ mới có quyền thêm hồ sơ phụ thuộc.' });
      return;
    }

    const result = await pool.query(
      `INSERT INTO family_members (family_id, user_id, display_name, role, is_dependent, managed_by, relationship)
       VALUES ($1, NULL, $2, 'member', TRUE, $3, $4)
       RETURNING id, family_id, display_name, role, is_dependent, managed_by, relationship, joined_at`,
      [familyId, displayName, userId, relationship || 'Người phụ thuộc']
    );

    res.status(201).json({
      message: 'Tạo hồ sơ thành viên phụ thuộc thành công.',
      member: result.rows[0],
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi tạo hồ sơ phụ thuộc.', error: (error as Error).message });
  }
};