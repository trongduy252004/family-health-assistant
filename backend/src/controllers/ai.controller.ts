import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware';
import { generateHealthAdvice, scanMedicalDocumentImage } from '../services/ai.service';
import { pool } from '../config/db';

export const askAssistant = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  const question = req.body.question || req.body.message;
  const { familyMemberId, presetIntent } = req.body;

  if (!userId || !question) {
    res.status(400).json({ message: 'Vui lòng cung cấp nội dung câu hỏi.' });
    return;
  }

  try {
    const result = await generateHealthAdvice({ userId, familyMemberId, question, presetIntent });
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    res.status(500).json({
      message: 'Lỗi khi kết nối trợ lý y tế AI.',
      error: (error as Error).message,
    });
  }
};

export const ocrScanDocument = async (req: AuthRequest, res: Response): Promise<void> => {
  const { imageBase64, imageUrl, documentType } = req.body;

  try {
    const extractedData = await scanMedicalDocumentImage({ imageBase64, imageUrl, documentType });
    res.status(200).json({
      success: true,
      message: 'Số hóa và trích xuất thông tin ảnh thành công.',
      extractedData,
    });
  } catch (error) {
    res.status(500).json({
      message: 'Lỗi khi trích xuất hình ảnh bằng AI Vision.',
      error: (error as Error).message,
    });
  }
};

export const getConversationHistory = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;

  try {
    const result = await pool.query(
      `SELECT id, role, content, intent, created_at 
       FROM ai_conversations 
       WHERE user_id = $1 
       ORDER BY created_at DESC 
       LIMIT 30`,
      [userId]
    );

    res.status(200).json({ history: result.rows });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi lấy lịch sử tư vấn AI.', error: (error as Error).message });
  }
};

export const symptomTriageHandler = async (req: AuthRequest, res: Response): Promise<void> => {
  const { bodyPart, symptoms, duration, severity, patientAge, patientGender, underlyingConditions } = req.body;

  if (!symptoms || !Array.isArray(symptoms) || symptoms.length === 0) {
    res.status(400).json({ message: 'Vui lòng chọn hoặc nhập ít nhất một triệu chứng.' });
    return;
  }

  try {
    const triage = await import('../services/ai.service').then((m) =>
      m.conductSymptomTriage({
        bodyPart,
        symptoms,
        duration,
        severity,
        patientAge,
        patientGender,
        underlyingConditions,
      })
    );
    res.status(200).json({ success: true, data: triage });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi sàng lọc triệu chứng.', error: (error as Error).message });
  }
};

export const drugInteractionHandler = async (req: AuthRequest, res: Response): Promise<void> => {
  const { medications } = req.body;

  if (!medications || !Array.isArray(medications)) {
    res.status(400).json({ message: 'Vui lòng cung cấp danh sách tên thuốc (mảng chuỗi).' });
    return;
  }

  try {
    const result = await import('../services/ai.service').then((m) => m.checkDrugInteractions(medications));
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi kiểm tra tương tác thuốc.', error: (error as Error).message });
  }
};

export const familyHealthScoreHandler = async (req: AuthRequest, res: Response): Promise<void> => {
  const { familyId } = req.params;

  if (!familyId) {
    res.status(400).json({ message: 'Thiếu mã nhóm gia đình (familyId).' });
    return;
  }

  try {
    const score = await import('../services/ai.service').then((m) =>
      m.calculateFamilyHealthScore(familyId as string)
    );
    res.status(200).json({ success: true, data: score });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi tính điểm sức khỏe gia đình.', error: (error as Error).message });
  }
};