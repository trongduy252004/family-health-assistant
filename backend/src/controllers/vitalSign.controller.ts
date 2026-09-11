import { Response } from 'express';
import { pool } from '../config/db';
import { AuthRequest } from '../middlewares/auth.middleware';
import { calculateBMI, assessVitalWarningLevel } from '../utils/healthCalculator';

// 1. Ghi nhận chỉ số sinh hiệu mới
export const addVitalSign = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  const {
    familyMemberId,
    systolicBp,
    diastolicBp,
    bloodGlucose,
    glucoseState,
    heartRate,
    height,
    weight,
    notes,
    measuredAt,
  } = req.body;

  if (!familyMemberId) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã thành viên được đo.' });
    return;
  }

  try {
    // Tự động tính BMI và mức độ cảnh báo
    const bmi = calculateBMI(height, weight);
    const warningLevel = assessVitalWarningLevel({
      systolicBp,
      diastolicBp,
      bloodGlucose,
      glucoseState,
      heartRate,
      height,
      weight,
    });

    const { temperature, tempLocation } = req.body;
    let formattedNotes = notes || '';
    if (temperature) {
      const locText = tempLocation ? ` (${tempLocation})` : '';
      const tempString = `[Nhiệt độ: ${temperature}°C${locText}]`;
      formattedNotes = formattedNotes ? `${tempString} - ${formattedNotes}` : tempString;
    }

    const result = await pool.query(
      `INSERT INTO vital_signs (
        family_member_id, recorded_by, systolic_bp, diastolic_bp, blood_glucose,
        glucose_state, heart_rate, height, weight, bmi, warning_level, notes, measured_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, COALESCE($13, CURRENT_TIMESTAMP))
      RETURNING *`,
      [
        familyMemberId,
        userId,
        systolicBp || null,
        diastolicBp || null,
        bloodGlucose || null,
        glucoseState || null,
        heartRate || null,
        height || null,
        weight || null,
        bmi || null,
        warningLevel,
        formattedNotes || null,
        measuredAt || null,
      ]
    );

    res.status(201).json({
      message: 'Ghi nhận chỉ số sinh hiệu thành công.',
      vitalSign: result.rows[0],
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi lưu chỉ số sinh hiệu.', error: (error as Error).message });
  }
};

// 2. Lấy lịch sử chỉ số sinh hiệu theo thành viên gia đình (sắp xếp theo thời gian mới nhất)
export const getMemberVitalSigns = async (req: AuthRequest, res: Response): Promise<void> => {
  const { familyMemberId } = req.params;

  try {
    const result = await pool.query(
      `SELECT vs.*, u.full_name AS recorder_name
       FROM vital_signs vs
       JOIN users u ON vs.recorded_by = u.id
       WHERE vs.family_member_id = $1
       ORDER BY vs.measured_at DESC
       LIMIT 50`,
      [familyMemberId]
    );

    res.status(200).json({ vitalSigns: result.rows });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi truy vấn lịch sử sinh hiệu.', error: (error as Error).message });
  }
};