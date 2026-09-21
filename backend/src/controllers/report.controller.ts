import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware';
import { pool } from '../config/db';

export const getClinicalSummaryReport = async (req: AuthRequest, res: Response): Promise<void> => {
  const { memberId } = req.params;

  if (!memberId) {
    res.status(400).json({ message: 'Thiếu mã định danh thành viên (memberId).' });
    return;
  }

  try {
    // 1. Thông tin bệnh nhân
    const memberRes = await pool.query(
      `SELECT fm.id, fm.display_name, fm.relationship,
              u.full_name, u.gender, u.date_of_birth, u.blood_type, u.height, u.weight,
              u.allergies, u.underlying_conditions, f.name as family_name
       FROM family_members fm
       LEFT JOIN users u ON fm.user_id = u.id
       JOIN families f ON fm.family_id = f.id
       WHERE fm.id = $1`,
      [memberId]
    );

    if (memberRes.rows.length === 0) {
      res.status(404).json({ message: 'Không tìm thấy thông tin bệnh nhân.' });
      return;
    }

    const patient = memberRes.rows[0];

    // 2. Thống kê sinh hiệu 30 ngày gần nhất
    const vitalsRes = await pool.query(
      `SELECT systolic_bp, diastolic_bp, blood_glucose, glucose_state, heart_rate, bmi, warning_level, measured_at
       FROM vital_signs
       WHERE family_member_id = $1
       ORDER BY measured_at DESC LIMIT 30`,
      [memberId]
    );

    const vitals = vitalsRes.rows || [];
    const validBP = vitals.filter((v: any) => v.systolic_bp && v.diastolic_bp);
    const avgSystolic = validBP.length
      ? Math.round(validBP.reduce((acc: number, v: any) => acc + Number(v.systolic_bp), 0) / validBP.length)
      : null;
    const avgDiastolic = validBP.length
      ? Math.round(validBP.reduce((acc: number, v: any) => acc + Number(v.diastolic_bp), 0) / validBP.length)
      : null;

    const validGlucose = vitals.filter((v: any) => v.blood_glucose);
    const avgGlucose = validGlucose.length
      ? (validGlucose.reduce((acc: number, v: any) => acc + Number(v.blood_glucose), 0) / validGlucose.length).toFixed(1)
      : null;

    // 3. Đơn thuốc hiện hành
    const medsRes = await pool.query(
      `SELECT m.name, m.dosage, m.frequency, m.instructions, mr.examination_date, mr.medical_facility
       FROM medications m
       JOIN prescriptions p ON m.prescription_id = p.id
       JOIN medical_records mr ON p.medical_record_id = mr.id
       WHERE mr.family_member_id = $1
       ORDER BY mr.examination_date DESC LIMIT 10`,
      [memberId]
    );

    // 4. Lịch sử khám gần nhất
    const recordsRes = await pool.query(
      `SELECT medical_facility, record_type, reason_for_visit, preliminary_diagnosis, doctor_conclusion, examination_date
       FROM medical_records
       WHERE family_member_id = $1
       ORDER BY examination_date DESC LIMIT 5`,
      [memberId]
    );

    const clinicalReport = {
      reportId: `CR-${Date.now().toString().slice(-6)}`,
      generatedAt: new Date().toISOString(),
      patientInfo: {
        fullName: patient.full_name || patient.display_name,
        relationship: patient.relationship,
        familyName: patient.family_name,
        gender: patient.gender === 'male' ? 'Nam' : patient.gender === 'female' ? 'Nữ' : 'Khác',
        dateOfBirth: patient.date_of_birth,
        bloodType: patient.blood_type || 'Chưa rõ',
        allergies: patient.allergies || 'Không có dị ứng thuốc/thực phẩm',
        underlyingConditions: patient.underlying_conditions || 'Không có tiền sử bệnh lý mạn tính',
        bmi: patient.height && patient.weight ? (Number(patient.weight) / ((Number(patient.height) / 100) ** 2)).toFixed(1) : 'Chưa đo',
      },
      vitalsSummary: {
        totalReadings: vitals.length,
        avgBloodPressure: avgSystolic && avgDiastolic ? `${avgSystolic}/${avgDiastolic} mmHg` : 'Chưa có đủ số liệu',
        avgBloodGlucose: avgGlucose ? `${avgGlucose} mmol/L` : 'Chưa có đủ số liệu',
        latestReadings: vitals.slice(0, 5),
      },
      activeMedications: medsRes.rows || [],
      recentExaminations: recordsRes.rows || [],
      qrVerificationCode: `FHA-VERIFY-${patient.id.slice(0, 8)}`,
    };

    res.status(200).json({
      success: true,
      report: clinicalReport,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi tạo báo cáo lâm sàng.', error: (error as Error).message });
  }
};
