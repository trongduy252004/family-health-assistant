import { GoogleGenAI } from '@google/genai';
import { pool } from '../config/db';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

export interface AskAssistantParams {
  userId: string;
  familyMemberId?: string;
  question: string;
}

export const generateHealthAdvice = async ({
  userId,
  familyMemberId,
  question,
}: AskAssistantParams): Promise<{ reply: string; intent: string }> => {
  let healthContext = 'Chưa có dữ liệu hồ sơ cá nhân.';

  // 1. Nếu có chỉ định thành viên, bóc tách hồ sơ y tế thực tế từ PostgreSQL
  if (familyMemberId) {
    const memberRes = await pool.query(
      `SELECT fm.display_name, fm.relationship, u.gender, u.date_of_birth, u.blood_type, u.allergies, u.underlying_conditions
       FROM family_members fm
       LEFT JOIN users u ON fm.user_id = u.id
       WHERE fm.id = $1`,
      [familyMemberId]
    );

    const vitalsRes = await pool.query(
      `SELECT systolic_bp, diastolic_bp, blood_glucose, glucose_state, heart_rate, bmi, warning_level, measured_at
       FROM vital_signs
       WHERE family_member_id = $1
       ORDER BY measured_at DESC
       LIMIT 3`,
      [familyMemberId]
    );

    const recordsRes = await pool.query(
      `SELECT medical_facility, preliminary_diagnosis, doctor_conclusion, examination_date
       FROM medical_records
       WHERE family_member_id = $1
       ORDER BY examination_date DESC
       LIMIT 2`,
      [familyMemberId]
    );

    if (memberRes.rows.length > 0) {
      const m = memberRes.rows[0];
      healthContext = `
        - Thành viên: ${m.display_name} (${m.relationship || 'Chưa rõ quan hệ'})
        - Giới tính: ${m.gender || 'Chưa cập nhật'}, Nhóm máu: ${m.blood_type || 'Chưa cập nhật'}
        - Dị ứng: ${m.allergies || 'Không có'}
        - Bệnh nền: ${m.underlying_conditions || 'Không có'}
        - 3 lần đo sinh hiệu gần nhất: ${JSON.stringify(vitalsRes.rows)}
        - 2 đợt khám gần nhất: ${JSON.stringify(recordsRes.rows)}
      `;
    }
  }

  // 2. Định nghĩa System Instruction y tế chuẩn mực
  const systemInstruction = `
    Bạn là Trợ lý Sức khỏe Gia đình AI (Family Health Assistant).
    Quy tắc ứng xử y tế nghiêm ngặt:
    1. Trả lời bằng tiếng Việt, giọng điệu ân cần, mạch lạc, dễ hiểu với gia đình.
    2. Nếu phát hiện triệu chứng nguy hiểm (huyết áp > 180/120, đường huyết cực đoan, khó thở, đau ngực trái dữ dội), phải yêu cầu người dùng gọi cấp cứu 115 hoặc đến bệnh viện ngay lập tức.
    3. Luôn kết luận bằng một dòng khuyến cáo pháp lý: "Lưu ý: Thông tin tư vấn chỉ mang tính tham khảo, không thể thay thế chỉ định trực tiếp từ bác sĩ chuyên khoa."
    4. Dựa vào ngữ cảnh bệnh án được cung cấp để cá nhân hóa lời khuyên (chế độ ăn uống, tập luyện, cảnh báo tương tác dị ứng).
  `;

  const prompt = `
    Hồ sơ y tế của người cần tư vấn:
    ${healthContext}

    Câu hỏi của người dùng:
    "${question}"
  `;

  // 3. Gọi mô hình Gemini
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: prompt,
    config: {
      systemInstruction,
      temperature: 0.3, // Giữ độ chính xác cao, hạn chế ảo giác
    },
  });

  const replyText = response.text || 'Xin lỗi, tôi không thể xử lý yêu cầu lúc này.';

  // Đánh giá intent cơ bản
  let intent = 'general_qa';
  if (/xét nghiệm|chỉ số|huyết áp|đường huyết|bmi/i.test(question)) intent = 'test_result_analysis';
  else if (/tóm tắt|bệnh án|lịch sử/i.test(question)) intent = 'summary';

  // 4. Lưu lại lịch sử hội thoại
  await pool.query(
    `INSERT INTO ai_conversations (user_id, role, content, intent)
     VALUES ($1, 'user', $2, $3), ($1, 'assistant', $4, $3)`,
    [userId, question, intent, replyText]
  );

  return { reply: replyText, intent };
};