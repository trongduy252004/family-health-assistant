import { Response } from 'express';
import { pool } from '../config/db';
import { AuthRequest } from '../middlewares/auth.middleware';

// 1. Thêm hoặc cập nhật Thẻ BHYT
export const addOrUpdateInsurance = async (req: AuthRequest, res: Response): Promise<void> => {
  const familyMemberId = req.body.familyMemberId;
  const cardNumber = req.body.cardNumber || req.body.insuranceNumber;
  const registeredHospital = req.body.registeredHospital;
  const expiryDate = req.body.expiryDate;
  const cardImageUrl = req.body.cardImageUrl;

  if (!familyMemberId || !cardNumber || !registeredHospital || !expiryDate) {
    res.status(400).json({ message: 'Vui lòng điền đầy đủ: thành viên, mã thẻ BHYT, nơi ĐKKCB ban đầu và ngày hết hạn.' });
    return;
  }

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
      [familyMemberId, cardNumber, registeredHospital, expiryDate, cardImageUrl || null]
    );

    res.status(200).json({ message: 'Đã lưu thẻ BHYT thành công.', insurance: saved.rows[0] });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi lưu thẻ BHYT.', error: (error as Error).message });
  }
};

// 2. Lấy thông tin Thẻ BHYT của thành viên
export const getMemberInsurance = async (req: AuthRequest, res: Response): Promise<void> => {
  const { memberId } = req.params;

  try {
    const result = await pool.query('SELECT * FROM health_insurances WHERE family_member_id = $1', [memberId]);
    res.status(200).json({ insurance: result.rows[0] || null });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi lấy thông tin BHYT.', error: (error as Error).message });
  }
};
