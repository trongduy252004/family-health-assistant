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

  if (measuredAt && new Date(measuredAt).getTime() > Date.now()) {
    res.status(400).json({ message: 'Không thể ghi nhận chỉ số sinh hiệu vào thời gian trong tương lai.' });
    return;
  }

  try {
    const { temperature, tempLocation, spO2, spo2 } = req.body;
    const cleanSpo2 = spO2 !== undefined ? spO2 : (spo2 !== undefined ? spo2 : null);
    const cleanNotes = notes || null;

    // Tự động tính BMI và mức độ cảnh báo
    const bmi = calculateBMI(height, weight);
    const warningLevel = assessVitalWarningLevel({
      systolicBp,
      diastolicBp,
      bloodGlucose,
      glucoseState,
      heartRate,
      temperature,
      spO2: cleanSpo2 ?? undefined,
      height,
      weight,
    });

    const result = await pool.query(
      `INSERT INTO vital_signs (
        family_member_id, recorded_by, systolic_bp, diastolic_bp, blood_glucose,
        glucose_state, heart_rate, temperature, temp_location, height, weight, bmi, spo2, warning_level, notes, measured_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, COALESCE($16, CURRENT_TIMESTAMP))
      RETURNING *`,
      [
        familyMemberId,
        userId,
        systolicBp || null,
        diastolicBp || null,
        bloodGlucose || null,
        glucoseState || null,
        heartRate || null,
        temperature || null,
        tempLocation || null,
        height || null,
        weight || null,
        bmi || null,
        cleanSpo2,
        warningLevel,
        cleanNotes,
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
       LEFT JOIN users u ON vs.recorded_by = u.id
       WHERE vs.family_member_id = $1
       ORDER BY vs.measured_at DESC
       LIMIT 100`,
      [familyMemberId]
    );

    res.status(200).json({ vitalSigns: result.rows });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi truy vấn lịch sử sinh hiệu.', error: (error as Error).message });
  }
};

// 3. Cập nhật chỉ số sinh hiệu
export const updateVitalSign = async (req: AuthRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  const {
    systolicBp,
    diastolicBp,
    bloodGlucose,
    glucoseState,
    heartRate,
    temperature,
    tempLocation,
    height,
    weight,
    notes,
    measuredAt,
  } = req.body;

  try {
    if (measuredAt && new Date(measuredAt).getTime() > Date.now()) {
      res.status(400).json({ message: 'Không thể cập nhật chỉ số sinh hiệu vào thời gian trong tương lai.' });
      return;
    }

    const { spO2, spo2 } = req.body;
    const cleanSpo2 = spO2 !== undefined ? spO2 : (spo2 !== undefined ? spo2 : null);

    const bmi = calculateBMI(height, weight);
    const warningLevel = assessVitalWarningLevel({
      systolicBp,
      diastolicBp,
      bloodGlucose,
      glucoseState,
      heartRate,
      temperature,
      spO2: cleanSpo2 ?? undefined,
      height,
      weight,
    });

    const result = await pool.query(
      `UPDATE vital_signs SET
        systolic_bp = COALESCE($1, systolic_bp),
        diastolic_bp = COALESCE($2, diastolic_bp),
        blood_glucose = COALESCE($3, blood_glucose),
        glucose_state = COALESCE($4, glucose_state),
        heart_rate = COALESCE($5, heart_rate),
        temperature = COALESCE($6, temperature),
        temp_location = COALESCE($7, temp_location),
        height = COALESCE($8, height),
        weight = COALESCE($9, weight),
        bmi = COALESCE($10, bmi),
        spo2 = COALESCE($11, spo2),
        warning_level = $12,
        notes = COALESCE($13, notes),
        measured_at = COALESCE($14, measured_at)
       WHERE id = $15
       RETURNING *`,
      [
        systolicBp || null,
        diastolicBp || null,
        bloodGlucose || null,
        glucoseState || null,
        heartRate || null,
        temperature || null,
        tempLocation || null,
        height || null,
        weight || null,
        bmi || null,
        cleanSpo2,
        warningLevel,
        notes || null,
        measuredAt || null,
        id,
      ]
    );

    if (result.rowCount === 0) {
      res.status(404).json({ message: 'Không tìm thấy bản ghi sinh hiệu.' });
      return;
    }

    res.status(200).json({
      message: 'Cập nhật chỉ số sinh hiệu thành công.',
      vitalSign: result.rows[0],
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi cập nhật sinh hiệu.', error: (error as Error).message });
  }
};

// 4. Xóa chỉ số sinh hiệu
export const deleteVitalSign = async (req: AuthRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  try {
    const result = await pool.query('DELETE FROM vital_signs WHERE id = $1 RETURNING *', [id]);
    if (result.rowCount === 0) {
      res.status(404).json({ message: 'Không tìm thấy bản ghi sinh hiệu.' });
      return;
    }
    res.status(200).json({ message: 'Đã xóa bản ghi sinh hiệu.' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi xóa bản ghi sinh hiệu.', error: (error as Error).message });
  }
};