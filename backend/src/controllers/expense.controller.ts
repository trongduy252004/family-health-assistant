import { Response } from 'express';
import { pool } from '../config/db';
import { AuthRequest } from '../middlewares/auth.middleware';

// 1. Thêm hoặc cập nhật Thẻ Bảo hiểm Y tế
export const upsertHealthInsurance = async (req: AuthRequest, res: Response): Promise<void> => {
  const { familyMemberId, cardNumber, registeredHospital, expiryDate, cardImageUrl } = req.body;

  if (!familyMemberId || !cardNumber) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã số thẻ BHYT.' });
    return;
  }

  const cleanHospital = (registeredHospital && String(registeredHospital).trim()) || null;
  const cleanExpiry = (expiryDate && String(expiryDate).trim()) || null;
  const cleanImageUrl = (cardImageUrl && String(cardImageUrl).trim()) || null;

  try {
    const existing = await pool.query('SELECT id FROM health_insurances WHERE family_member_id = $1', [familyMemberId]);

    let result;
    if (existing.rows.length > 0) {
      result = await pool.query(
        `UPDATE health_insurances 
         SET card_number = $1, registered_hospital = $2, expiry_date = $3, card_image_url = $4
         WHERE family_member_id = $5
         RETURNING *`,
        [String(cardNumber).trim().toUpperCase(), cleanHospital, cleanExpiry, cleanImageUrl, familyMemberId]
      );
    } else {
      result = await pool.query(
        `INSERT INTO health_insurances (family_member_id, card_number, registered_hospital, expiry_date, card_image_url)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [familyMemberId, String(cardNumber).trim().toUpperCase(), cleanHospital, cleanExpiry, cleanImageUrl]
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

// 4. Thống kê chi phí toàn bộ hộ gia đình (kèm chi tiết từng thành viên và theo loại chi phí)
export const getFamilyExpensesStats = async (req: AuthRequest, res: Response): Promise<void> => {
  const { familyId } = req.params;

  try {
    // 1. Thống kê tổng quan chi phí gia đình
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

    // 2. Thống kê tổng chi phí theo từng thành viên
    const memberBreakdownRes = await pool.query(
      `SELECT 
        fm.id AS member_id,
        fm.display_name,
        COALESCE(SUM(me.total_amount), 0) AS member_total,
        COALESCE(SUM(me.insurance_covered), 0) AS member_insurance
       FROM family_members fm
       LEFT JOIN medical_expenses me ON me.family_member_id = fm.id
       WHERE fm.family_id = $1
       GROUP BY fm.id, fm.display_name
       ORDER BY member_total DESC, fm.display_name ASC`,
      [familyId]
    );

    // 3. Thống kê chi tiết theo loại chi phí cho từng thành viên
    const memberCatRes = await pool.query(
      `SELECT 
        me.family_member_id AS member_id,
        COALESCE(me.category, 'Khác') AS category,
        COUNT(me.id) AS count,
        COALESCE(SUM(me.total_amount), 0) AS total,
        COALESCE(SUM(me.insurance_covered), 0) AS insurance_covered
       FROM medical_expenses me
       JOIN family_members fm ON me.family_member_id = fm.id
       WHERE fm.family_id = $1
       GROUP BY me.family_member_id, COALESCE(me.category, 'Khác')
       ORDER BY total DESC`,
      [familyId]
    );

    // 4. Thống kê chi tiết loại chi phí toàn bộ gia đình
    const familyCatRes = await pool.query(
      `SELECT 
        COALESCE(me.category, 'Khác') AS category,
        COUNT(me.id) AS count,
        COALESCE(SUM(me.total_amount), 0) AS total,
        COALESCE(SUM(me.insurance_covered), 0) AS insurance_covered
       FROM medical_expenses me
       JOIN family_members fm ON me.family_member_id = fm.id
       WHERE fm.family_id = $1
       GROUP BY COALESCE(me.category, 'Khác')
       ORDER BY total DESC`,
      [familyId]
    );

    const memberBreakdown = memberBreakdownRes.rows.map((m) => {
      const cats = memberCatRes.rows
        .filter((c) => c.member_id === m.member_id)
        .map((c) => ({
          category: c.category,
          count: parseInt(c.count, 10) || 0,
          total: Number(c.total || 0),
          insurance_covered: Number(c.insurance_covered || 0),
        }));
      return {
        member_id: m.member_id,
        display_name: m.display_name,
        member_total: Number(m.member_total || 0),
        member_insurance: Number(m.member_insurance || 0),
        categories: cats,
      };
    });

    // 5. Toàn bộ danh sách chi phí của cả gia đình để hỗ trợ biểu đồ chi tiết theo thành viên/thời gian
    const allExpensesRes = await pool.query(
      `SELECT me.*, fm.display_name AS member_name
       FROM medical_expenses me
       JOIN family_members fm ON me.family_member_id = fm.id
       WHERE fm.family_id = $1
       ORDER BY me.expense_date DESC`,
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
      memberBreakdown,
      categoryBreakdown: familyCatRes.rows.map((c) => ({
        category: c.category,
        count: parseInt(c.count, 10) || 0,
        total: Number(c.total || 0),
        insurance_covered: Number(c.insurance_covered || 0),
      })),
      allExpenses: allExpensesRes.rows,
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
