import { Response } from 'express';
import { pool } from '../config/db';
import { AuthRequest } from '../middlewares/auth.middleware';

// 1. Thêm hoặc cập nhật Thẻ BHYT
export const addOrUpdateInsurance = async (req: AuthRequest, res: Response): Promise<void> => {
  const familyMemberId = req.body.familyMemberId || req.body.family_member_id;
  const cardNumber = req.body.cardNumber || req.body.card_number || req.body.insuranceNumber;
  const registeredHospital = req.body.registeredHospital || req.body.registered_hospital;
  const expiryDate = req.body.expiryDate || req.body.expiry_date;
  const cardImageUrl = req.body.cardImageUrl || req.body.card_image_url;

  if (!familyMemberId || !cardNumber) {
    res.status(400).json({ message: 'Vui lòng điền mã số thẻ BHYT.' });
    return;
  }

  const cleanHospital = (registeredHospital && String(registeredHospital).trim()) || null;
  const cleanExpiry = (expiryDate && String(expiryDate).trim()) || null;
  const cleanImageUrl = (cardImageUrl && String(cardImageUrl).trim()) || null;

  try {
    const saved = await pool.query(
      `INSERT INTO health_insurances (family_member_id, card_number, registered_hospital, expiry_date, card_image_url)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (family_member_id) DO UPDATE SET
         card_number = EXCLUDED.card_number,
         registered_hospital = EXCLUDED.registered_hospital,
         expiry_date = EXCLUDED.expiry_date,
         card_image_url = EXCLUDED.card_image_url
       RETURNING *`,
      [familyMemberId, String(cardNumber).trim().toUpperCase(), cleanHospital, cleanExpiry, cleanImageUrl]
    );

    res.status(200).json({ message: 'Đã lưu thẻ BHYT thành công.', insurance: saved.rows[0] });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi lưu thẻ BHYT.', error: (error as Error).message });
  }
};

// 2. Lấy danh sách thẻ BHYT sắp hết hạn (trong vòng 7 ngày) hoặc đã hết hạn của gia đình
export const getExpiringInsurances = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  if (!userId) {
    res.status(401).json({ message: 'Chưa xác thực người dùng.' });
    return;
  }

  try {
    const result = await pool.query(
      `SELECT hi.*, fm.display_name as member_name, f.name as family_name
       FROM health_insurances hi
       JOIN family_members fm ON hi.family_member_id = fm.id
       JOIN families f ON fm.family_id = f.id
       JOIN family_members current_fm ON current_fm.family_id = f.id
       WHERE current_fm.user_id = $1
         AND hi.expiry_date <= (CURRENT_DATE + INTERVAL '7 days')
       ORDER BY hi.expiry_date ASC`,
      [userId]
    );

    res.status(200).json({ insurances: result.rows || [] });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi kiểm tra BHYT sắp hết hạn.', error: (error as Error).message });
  }
};

// 3. Lấy thông tin Thẻ BHYT của thành viên
export const getMemberInsurance = async (req: AuthRequest, res: Response): Promise<void> => {
  const { memberId } = req.params;

  try {
    const result = await pool.query('SELECT * FROM health_insurances WHERE family_member_id = $1', [memberId]);
    res.status(200).json({ insurance: result.rows[0] || null });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi lấy thông tin BHYT.', error: (error as Error).message });
  }
};
