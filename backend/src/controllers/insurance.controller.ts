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
    const existing = await pool.query('SELECT id FROM health_insurances WHERE family_member_id = $1', [familyMemberId]);

    if (existing.rows.length > 0) {
      const updated = await pool.query(
        `UPDATE health_insurances
         SET card_number = $1, registered_hospital = $2, expiry_date = $3, card_image_url = $4
         WHERE family_member_id = $5
         RETURNING *`,
        [cardNumber, registeredHospital, expiryDate, cardImageUrl || null, familyMemberId]
      );
      res.status(200).json({ message: 'Cập nhật thẻ BHYT thành công.', insurance: updated.rows[0] });
      return;
    }

    const created = await pool.query(
      `INSERT INTO health_insurances (family_member_id, card_number, registered_hospital, expiry_date, card_image_url)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [familyMemberId, cardNumber, registeredHospital, expiryDate, cardImageUrl || null]
    );

    res.status(201).json({ message: 'Thêm thẻ BHYT thành công.', insurance: created.rows[0] });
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
