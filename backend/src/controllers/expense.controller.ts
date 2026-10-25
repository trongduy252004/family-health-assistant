import { Response } from 'express';
import { pool } from '../config/db';
import { AuthRequest } from '../middlewares/auth.middleware';

// 1. Thêm hoặc cập nhật Thẻ Bảo hiểm Y tế
export const upsertHealthInsurance = async (req: AuthRequest, res: Response): Promise<void> => {
  const { familyMemberId, cardNumber, registeredHospital, expiryDate, cardImageUrl } = req.body;

  if (!familyMemberId || !cardNumber || !registeredHospital || !expiryDate) {
    res.status(400).json({ message: 'Vui lòng cung cấp đủ thông tin BHYT: mã thành viên, số thẻ, nơi KCB ban đầu và hạn dùng.' });
    return;
  }

  try {
    const existing = await pool.query('SELECT id FROM health_insurances WHERE family_member_id = $1', [familyMemberId]);

    let result;
    if (existing.rows.length > 0) {
      result = await pool.query(
        `UPDATE health_insurances 
         SET card_number = $1, registered_hospital = $2, expiry_date = $3, card_image_url = $4
         WHERE family_member_id = $5
         RETURNING *`,
        [cardNumber, registeredHospital, expiryDate, cardImageUrl || null, familyMemberId]
      );
    } else {
      result = await pool.query(
        `INSERT INTO health_insurances (family_member_id, card_number, registered_hospital, expiry_date, card_image_url)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [familyMemberId, cardNumber, registeredHospital, expiryDate, cardImageUrl || null]
      );
    }

    res.status(200).json({
      message: 'Cập nhật thông tin thẻ BHYT thành công.',
      insurance: result.rows[0],
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi lưu thẻ BHYT.', error: (error as Error).message });
  }
};

// 2. Ghi nhận chi phí khám chữa bệnh
export const addMedicalExpense = async (req: AuthRequest, res: Response): Promise<void> => {
  const {
    familyMemberId,
    medicalRecordId,
    category = 'Khám bệnh',
    amount,
    consultationFee = 0,
    labTestFee = 0,
    medicineFee = 0,
    insuranceCovered = 0,
    expenseDate,
    notes,
    receiptUrl,
    receiptImageUrl,
  } = req.body;

  if (!familyMemberId || !expenseDate) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã thành viên và ngày phát sinh chi phí.' });
    return;
  }

  let cFee = Number(consultationFee || 0);
  let lFee = Number(labTestFee || 0);
  let mFee = Number(medicineFee || 0);

  if (amount && Number(amount) > 0) {
    const numAmt = Number(amount);
    if (category === 'Khám bệnh') cFee = numAmt;
    else if (category === 'Mua thuốc') mFee = numAmt;
    else if (category === 'Xét nghiệm') lFee = numAmt;
  }

  const finalAmount = amount
    ? Number(amount)
    : Math.max(0, cFee + lFee + mFee - Number(insuranceCovered));

  try {
    const result = await pool.query(
      `INSERT INTO medical_expenses (
        family_member_id, medical_record_id, category, consultation_fee, lab_test_fee,
        medicine_fee, insurance_covered, total_amount, expense_date, notes, receipt_url
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING *`,
      [
        familyMemberId,
        medicalRecordId || null,
        category,
        cFee,
        lFee,
        mFee,
        insuranceCovered,
        finalAmount,
        expenseDate,
        notes || null,
        receiptUrl || receiptImageUrl || null,
      ]
    );

    res.status(201).json({
      message: 'Ghi nhận chi phí y tế thành công.',
      expense: result.rows[0],
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi lưu chi phí y tế.', error: (error as Error).message });
  }
};

// 3. Thống kê tổng chi phí y tế theo thành viên gia đình
export const getMemberExpensesSummary = async (req: AuthRequest, res: Response): Promise<void> => {
  const { familyMemberId } = req.params;

  try {
    const listRes = await pool.query(
      `SELECT * FROM medical_expenses WHERE family_member_id = $1 ORDER BY expense_date DESC`,
      [familyMemberId]
    );

    const statsRes = await pool.query(
      `SELECT 
        COALESCE(SUM(consultation_fee), 0) AS total_consultation,
        COALESCE(SUM(lab_test_fee), 0) AS total_lab_tests,
        COALESCE(SUM(medicine_fee), 0) AS total_medicine,
        COALESCE(SUM(insurance_covered), 0) AS total_insurance_saved,
        COALESCE(SUM(total_amount), 0) AS total_out_of_pocket
       FROM medical_expenses
       WHERE family_member_id = $1`,
      [familyMemberId]
    );

    res.status(200).json({
      summary: statsRes.rows[0],
      expenses: listRes.rows,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi lấy thống kê chi phí.', error: (error as Error).message });
  }
};

// 4. Thống kê chi phí toàn bộ hộ gia đình
export const getFamilyExpensesStats = async (req: AuthRequest, res: Response): Promise<void> => {
  const { familyId } = req.params;

  try {
    const statsRes = await pool.query(
      `SELECT 
        COALESCE(SUM(me.consultation_fee), 0) AS total_consultation,
        COALESCE(SUM(me.lab_test_fee), 0) AS total_lab_tests,
        COALESCE(SUM(me.medicine_fee), 0) AS total_medicine,
        COALESCE(SUM(me.insurance_covered), 0) AS total_insurance_covered,
        COALESCE(SUM(me.total_amount), 0) AS total_out_of_pocket
       FROM medical_expenses me
       JOIN family_members fm ON me.family_member_id = fm.id
       WHERE fm.family_id = $1`,
      [familyId]
    );

    const memberBreakdownRes = await pool.query(
      `SELECT 
        fm.id AS member_id,
        fm.display_name,
        COALESCE(SUM(me.total_amount), 0) AS member_total
       FROM family_members fm
       LEFT JOIN medical_expenses me ON me.family_member_id = fm.id
       WHERE fm.family_id = $1
       GROUP BY fm.id, fm.display_name`,
      [familyId]
    );

    res.status(200).json({
      overall: statsRes.rows[0] || {
        total_consultation: 0,
        total_lab_tests: 0,
        total_medicine: 0,
        total_insurance_covered: 0,
        total_out_of_pocket: 0,
      },
      memberBreakdown: memberBreakdownRes.rows,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi tính toán chi phí gia đình.', error: (error as Error).message });
  }
};

// 5. Xóa khoản chi phí y tế
export const deleteMedicalExpense = async (req: AuthRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  try {
    const result = await pool.query('DELETE FROM medical_expenses WHERE id = $1 RETURNING id', [id]);
    if (result.rowCount === 0) {
      res.status(404).json({ message: 'Không tìm thấy khoản chi phí này.' });
      return;
    }
    res.status(200).json({ message: 'Đã xóa khoản chi phí y tế thành công.' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi xóa chi phí y tế.', error: (error as Error).message });
  }
};
