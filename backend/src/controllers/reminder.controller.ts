import { Response } from 'express';
import { pool } from '../config/db';
import { AuthRequest } from '../middlewares/auth.middleware';

// 1. Tạo lịch nhắc nhở mới
export const createReminder = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  const {
    familyMemberId,
    reminderType,
    title,
    notes,
    frequencyType,
    reminderTimes, // Mảng chuỗi thời gian, ví dụ: ["08:00:00", "20:00:00"]
  } = req.body;

  if (!familyMemberId || !reminderType || !title || !frequencyType || !reminderTimes || reminderTimes.length === 0) {
    res.status(400).json({
      message: 'Vui lòng cung cấp đầy đủ thông tin: thành viên, loại nhắc nhở, tiêu đề, tần suất và khung giờ nhắc.',
    });
    return;
  }

  try {
    const result = await pool.query(
      `INSERT INTO reminders (
        family_member_id, created_by, reminder_type, title, notes, frequency_type, reminder_times
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *`,
      [familyMemberId, userId, reminderType, title, notes || null, frequencyType, reminderTimes]
    );

    res.status(201).json({
      message: 'Tạo lịch nhắc nhở y tế thành công.',
      reminder: result.rows[0],
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi tạo nhắc nhở.', error: (error as Error).message });
  }
};

// 2. Lấy danh sách nhắc nhở theo thành viên gia đình
export const getMemberReminders = async (req: AuthRequest, res: Response): Promise<void> => {
  const { familyMemberId } = req.params;

  try {
    const query = `
      SELECT 
        r.*,
        u.full_name AS creator_name,
        COALESCE(
          json_agg(rl.* ORDER BY rl.scheduled_time DESC) FILTER (WHERE rl.id IS NOT NULL),
          '[]'::json
        ) AS recent_logs
      FROM reminders r
      JOIN users u ON r.created_by = u.id
      LEFT JOIN reminder_logs rl ON r.id = rl.reminder_id AND rl.scheduled_time >= CURRENT_DATE
      WHERE r.family_member_id = $1 AND r.is_active = TRUE
      GROUP BY r.id, u.full_name
      ORDER BY r.created_at DESC
    `;

    const result = await pool.query(query, [familyMemberId]);

    res.status(200).json({ reminders: result.rows });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi lấy danh sách nhắc nhở.', error: (error as Error).message });
  }
};

// 3. Ghi nhận nhật ký tuân thủ uống thuốc/khám bệnh (Log Action)
export const logReminderAction = async (req: AuthRequest, res: Response): Promise<void> => {
  const { reminderId } = req.params;
  const { scheduledTime, status } = req.body; // status: 'completed' | 'skipped'

  if (!scheduledTime || !status || !['completed', 'skipped'].includes(status)) {
    res.status(400).json({ message: 'Vui lòng cung cấp mốc giờ dự kiến và trạng thái hợp lệ (completed/skipped).' });
    return;
  }

  try {
    const result = await pool.query(
      `INSERT INTO reminder_logs (reminder_id, scheduled_time, status, action_time)
       VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
       RETURNING *`,
      [reminderId, scheduledTime, status]
    );

    res.status(201).json({
      message: 'Cập nhật trạng thái nhắc nhở thành công.',
      log: result.rows[0],
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi ghi nhận nhật ký nhắc nhở.', error: (error as Error).message });
  }
};