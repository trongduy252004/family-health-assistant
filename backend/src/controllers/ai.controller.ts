import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware';
import { generateHealthAdvice } from '../services/ai.service';
import { pool } from '../config/db';

export const askAssistant = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  const { familyMemberId, question } = req.body;

  if (!userId || !question) {
    res.status(400).json({ message: 'Vui lòng cung cấp nội dung câu hỏi.' });
    return;
  }

  try {
    const result = await generateHealthAdvice({ userId, familyMemberId, question });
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