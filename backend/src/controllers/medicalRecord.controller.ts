import { Response } from 'express';
import { pool } from '../config/db';
import { AuthRequest } from '../middlewares/auth.middleware';
import { MedicationItem } from '../types';

// 1. Tạo hồ sơ khám bệnh kèm đơn thuốc (sử dụng Transaction)
export const createMedicalRecord = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  const {
    familyMemberId,
    medicalFacility,
    recordType,
    reasonForVisit,
    preliminaryDiagnosis,
    doctorConclusion,
    documentImageUrl,
    documentImages,
    examinationDate,
    prescription, // { prescriptionName?: string, medications?: MedicationItem[] }
  } = req.body;

  const docImg = documentImages && Array.isArray(documentImages) && documentImages.length > 0
    ? JSON.stringify(documentImages)
    : documentImageUrl
      ? (typeof documentImageUrl === 'string' && documentImageUrl.startsWith('[') ? documentImageUrl : JSON.stringify([documentImageUrl]))
      : null;

  if (!familyMemberId || !medicalFacility || !recordType || !reasonForVisit || !examinationDate) {
    res.status(400).json({
      message: 'Vui lòng điền đủ các trường bắt buộc: thành viên, nơi khám, loại khám, lý do khám và ngày khám.',
    });
    return;
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Lưu thông tin hồ sơ khám bệnh
    const recordResult = await client.query(
      `INSERT INTO medical_records (
        family_member_id, recorded_by, medical_facility, record_type,
        reason_for_visit, preliminary_diagnosis, doctor_conclusion,
        document_image_url, examination_date
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *`,
      [
        familyMemberId,
        userId,
        medicalFacility,
        recordType,
        reasonForVisit,
        preliminaryDiagnosis || null,
        doctorConclusion || null,
        docImg,
        examinationDate,
      ]
    );

    const newRecord = recordResult.rows[0];
    let createdPrescription = null;
    const createdMedications: any[] = [];

    // 2. Nếu có gửi kèm đơn thuốc, lưu bảng prescriptions và medications
    if (prescription && prescription.medications && prescription.medications.length > 0) {
      const presResult = await client.query(
        `INSERT INTO prescriptions (medical_record_id, prescription_name)
         VALUES ($1, $2)
         RETURNING *`,
        [newRecord.id, prescription.prescriptionName || 'Đơn thuốc điều trị']
      );
      createdPrescription = presResult.rows[0];

      // Lưu từng mục thuốc trong đơn
      for (const med of prescription.medications as MedicationItem[]) {
        const medResult = await client.query(
          `INSERT INTO medications (
            prescription_id, name, dosage, frequency, timing, instructions, start_date, end_date
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          RETURNING *`,
          [
            createdPrescription.id,
            med.name,
            med.dosage,
            med.frequency,
            JSON.stringify(med.timing || ['08:00']),
            med.instructions || 'Uống theo chỉ định',
            med.startDate || new Date().toISOString().split('T')[0],
            med.endDate || null,
          ]
        );
        createdMedications.push(medResult.rows[0]);
      }
    }

    await client.query('COMMIT');

    res.status(201).json({
      message: 'Tạo hồ sơ khám bệnh và đơn thuốc thành công.',
      medicalRecord: {
        ...newRecord,
        prescription: createdPrescription
          ? {
              ...createdPrescription,
              medications: createdMedications,
            }
          : null,
      },
    });
  } catch (error) {
    console.error('❌ Error in createMedicalRecord:', error);
    await client.query('ROLLBACK');
    res.status(500).json({
      message: 'Lỗi hệ thống khi lưu hồ sơ khám bệnh.',
      error: (error as Error).message,
    });
  } finally {
    client.release();
  }
};

// 2. Lấy danh sách hồ sơ khám của thành viên (kèm đơn thuốc và chi phí)
export const getMemberMedicalRecords = async (req: AuthRequest, res: Response): Promise<void> => {
  const { familyMemberId } = req.params;

  try {
    const query = `
      SELECT 
        mr.*,
        u.full_name AS recorder_name,
        COALESCE(
          json_agg(
            json_build_object(
              'id', p.id,
              'prescription_name', p.prescription_name,
              'medications', (
                SELECT COALESCE(json_agg(m.*), '[]'::json)
                FROM medications m
                WHERE m.prescription_id = p.id
              )
            )
          ) FILTER (WHERE p.id IS NOT NULL), '[]'::json
        ) AS prescriptions,
        (
          SELECT json_build_object(
            'id', me.id,
            'consultation_fee', me.consultation_fee,
            'lab_test_fee', me.lab_test_fee,
            'medicine_fee', me.medicine_fee,
            'insurance_covered', me.insurance_covered,
            'total_amount', me.total_amount,
            'notes', me.notes,
            'receipt_url', me.receipt_url
          )
          FROM medical_expenses me
          WHERE me.medical_record_id = mr.id
          LIMIT 1
        ) AS expense
      FROM medical_records mr
      LEFT JOIN users u ON mr.recorded_by = u.id
      LEFT JOIN prescriptions p ON mr.id = p.medical_record_id
      WHERE mr.family_member_id = $1
      GROUP BY mr.id, u.full_name
      ORDER BY mr.examination_date DESC
    `;

    const result = await pool.query(query, [familyMemberId]);

    res.status(200).json({ medicalRecords: result.rows });
  } catch (error) {
    res.status(500).json({
      message: 'Lỗi khi truy vấn danh sách hồ sơ khám bệnh.',
      error: (error as Error).message,
    });
  }
};

// 3. Lấy chi tiết một hồ sơ khám bệnh cụ thể
export const getMedicalRecordDetail = async (req: AuthRequest, res: Response): Promise<void> => {
  const { id } = req.params;

  try {
    const query = `
      SELECT 
        mr.*,
        u.full_name AS recorder_name,
        COALESCE(
          json_agg(
            json_build_object(
              'id', p.id,
              'prescription_name', p.prescription_name,
              'medications', (
                SELECT COALESCE(json_agg(m.*), '[]'::json)
                FROM medications m
                WHERE m.prescription_id = p.id
              )
            )
          ) FILTER (WHERE p.id IS NOT NULL), '[]'::json
        ) AS prescriptions,
        (
          SELECT json_build_object(
            'id', me.id,
            'consultation_fee', me.consultation_fee,
            'lab_test_fee', me.lab_test_fee,
            'medicine_fee', me.medicine_fee,
            'insurance_covered', me.insurance_covered,
            'total_amount', me.total_amount,
            'notes', me.notes,
            'receipt_url', me.receipt_url
          )
          FROM medical_expenses me
          WHERE me.medical_record_id = mr.id
          LIMIT 1
        ) AS expense
      FROM medical_records mr
      LEFT JOIN users u ON mr.recorded_by = u.id
      LEFT JOIN prescriptions p ON mr.id = p.medical_record_id
      WHERE mr.id = $1
      GROUP BY mr.id, u.full_name
    `;

    const result = await pool.query(query, [id]);

    if (result.rows.length === 0) {
      res.status(404).json({ message: 'Không tìm thấy hồ sơ khám bệnh.' });
      return;
    }

    res.status(200).json({ medicalRecord: result.rows[0] });
  } catch (error) {
    res.status(500).json({
      message: 'Lỗi khi lấy chi tiết hồ sơ khám bệnh.',
      error: (error as Error).message,
    });
  }
};

// 4. Cập nhật hồ sơ khám bệnh
export const updateMedicalRecord = async (req: AuthRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  const {
    medicalFacility,
    recordType,
    reasonForVisit,
    preliminaryDiagnosis,
    doctorConclusion,
    documentImageUrl,
    documentImages,
    examinationDate,
    prescription,
  } = req.body;

  const docImg = documentImages && Array.isArray(documentImages) && documentImages.length > 0
    ? JSON.stringify(documentImages)
    : documentImageUrl
      ? (typeof documentImageUrl === 'string' && documentImageUrl.startsWith('[') ? documentImageUrl : JSON.stringify([documentImageUrl]))
      : null;

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const updateResult = await client.query(
      `UPDATE medical_records
       SET medical_facility = COALESCE($1, medical_facility),
           record_type = COALESCE($2, record_type),
           reason_for_visit = COALESCE($3, reason_for_visit),
           preliminary_diagnosis = $4,
           doctor_conclusion = $5,
           document_image_url = COALESCE($6, document_image_url),
           examination_date = COALESCE($7, examination_date),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $8
       RETURNING *`,
      [
        medicalFacility || null,
        recordType || null,
        reasonForVisit || null,
        preliminaryDiagnosis || null,
        doctorConclusion || null,
        docImg,
        examinationDate || null,
        id,
      ]
    );

    if (updateResult.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({ message: 'Không tìm thấy hồ sơ khám bệnh để cập nhật.' });
      return;
    }

    const updatedRecord = updateResult.rows[0];

    if (prescription && prescription.medications) {
      await client.query(
        'DELETE FROM medications WHERE prescription_id IN (SELECT id FROM prescriptions WHERE medical_record_id = $1)',
        [id]
      );
      await client.query('DELETE FROM prescriptions WHERE medical_record_id = $1', [id]);

      if (prescription.medications.length > 0) {
        const presResult = await client.query(
          `INSERT INTO prescriptions (medical_record_id, prescription_name)
           VALUES ($1, $2)
           RETURNING *`,
          [id, prescription.prescriptionName || 'Đơn thuốc điều trị']
        );
        const createdPrescription = presResult.rows[0];

        for (const med of prescription.medications as MedicationItem[]) {
          await client.query(
            `INSERT INTO medications (
              prescription_id, name, dosage, frequency, timing, instructions, start_date, end_date
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [
              createdPrescription.id,
              med.name,
              med.dosage,
              med.frequency,
              typeof med.timing === 'string' ? med.timing : JSON.stringify(med.timing || []),
              med.instructions,
              med.startDate,
              med.endDate || null,
            ]
          );
        }
      }
    }

    await client.query('COMMIT');

    res.status(200).json({
      message: 'Cập nhật hồ sơ khám bệnh thành công.',
      medicalRecord: updatedRecord,
    });
  } catch (error) {
    await client.query('ROLLBACK');
    res.status(500).json({
      message: 'Lỗi khi cập nhật hồ sơ khám bệnh.',
      error: (error as Error).message,
    });
  } finally {
    client.release();
  }
};

// 5. Xóa hồ sơ khám bệnh (kèm đơn thuốc và thuốc)
export const deleteMedicalRecord = async (req: AuthRequest, res: Response): Promise<void> => {
  const { id } = req.params;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      'DELETE FROM medications WHERE prescription_id IN (SELECT id FROM prescriptions WHERE medical_record_id = $1)',
      [id]
    );
    await client.query('DELETE FROM prescriptions WHERE medical_record_id = $1', [id]);

    const result = await client.query('DELETE FROM medical_records WHERE id = $1 RETURNING *', [id]);

    if (result.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({ message: 'Không tìm thấy hồ sơ khám bệnh để xóa.' });
      return;
    }

    await client.query('COMMIT');
    res.status(200).json({ message: 'Đã xóa hồ sơ khám bệnh thành công.' });
  } catch (error) {
    await client.query('ROLLBACK');
    res.status(500).json({
      message: 'Lỗi khi xóa hồ sơ khám bệnh.',
      error: (error as Error).message,
    });
  } finally {
    client.release();
  }
};