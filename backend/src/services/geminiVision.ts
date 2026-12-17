import { GoogleGenAI } from '@google/genai';

/**
 * Helper dùng chung cho các tính năng AI Vision (quét đơn thuốc, đọc màn hình máy đo, OCR bệnh án).
 *
 * Các điểm cải thiện so với bản cũ:
 *  - Ưu tiên model Flash đầy đủ (đọc chữ viết tay / số LCD tốt hơn bản Lite).
 *  - Thử model kế tiếp với MỌI lỗi (timeout, 500, 400 do model không hỗ trợ...) chứ không chỉ 429/404.
 *  - Ép Gemini trả JSON (responseMimeType) + temperature thấp để kết quả ổn định.
 *  - Nhận diện đúng mimeType từ magic bytes (PNG/WEBP/HEIC...) thay vì luôn gán image/jpeg.
 *  - Ném lỗi rõ ràng (VisionError) thay vì trả dữ liệu mẫu giả gây hiểu nhầm.
 */

export class VisionError extends Error {
  status: number;
  code: string;
  constructor(message: string, code: string, status = 422) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

// Đo thực tế: với ảnh, lite trả lời ~1-5s; 3.5-flash và flash-latest hay quá tải (timeout) nên để sau làm dự phòng
const VISION_MODELS = ['gemini-flash-lite-latest', 'gemini-3.5-flash', 'gemini-flash-latest'];

const getClient = (): GoogleGenAI | null => {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (key && key.length > 20) return new GoogleGenAI({ apiKey: key });
  return null;
};
//Xác định định dạng ảnh
// detectMimeType xem các byte đầu của ảnh để nhận diện PNG, JPEG, WEBP, HEIC hoặc GIF. 
// Nếu không nhận ra thì dùng MIME type được khai báo, mặc định là JPEG.
const detectMimeType = (buf: Buffer, declared?: string): string => {
  if (buf.length > 12) {
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
    if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
    if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
    const ftyp = buf.toString('ascii', 4, 12);
    if (ftyp.startsWith('ftypheic') || ftyp.startsWith('ftypheix') || ftyp.startsWith('ftypmif1')) return 'image/heic';
    if (buf.toString('ascii', 0, 3) === 'GIF') return 'image/gif';
  }
  return declared || 'image/jpeg';
};

/** Chuẩn hoá chuỗi base64 (có hoặc không có tiền tố data URI) thành inlineData cho Gemini. */
export const toInlineImagePart = (imageBase64: string) => {
  const declared = imageBase64.match(/^data:([^;]+);base64,/)?.[1];
  const clean = imageBase64.replace(/^data:[^;]+;base64,/, '').replace(/\s/g, '');
  if (!clean || clean.length < 200) {
    throw new VisionError('Ảnh không hợp lệ hoặc bị rỗng. Vui lòng chụp lại.', 'INVALID_IMAGE', 400);
  }
  const buf = Buffer.from(clean.slice(0, 64), 'base64');
  // Ảnh quá lớn (>18MB base64) sẽ bị Gemini từ chối
  if (clean.length > 18 * 1024 * 1024) {
    throw new VisionError('Ảnh quá lớn. Vui lòng chụp lại với độ phân giải thấp hơn.', 'IMAGE_TOO_LARGE', 413);
  }
  return { inlineData: { mimeType: detectMimeType(buf, declared), data: clean } };
};

/** Bóc JSON từ phản hồi của model (chịu được ```json fences và text thừa). */
export const extractJson = <T = any>(raw: string): T | null => {
  if (!raw) return null;
  const stripped = raw.replace(/```(?:json)?/gi, '').trim();
  try {
    return JSON.parse(stripped);
  } catch {}
  const start = stripped.indexOf('{');
  const end = stripped.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(stripped.slice(start, end + 1));
    } catch {}
  }
  return null;
};

/**
 * Gửi 1 ảnh + prompt lên Gemini Vision và trả về JSON đã parse.
 * Ném VisionError khi không có API key, mọi model đều lỗi, hoặc model không trả JSON.
 */
export const runVisionJson = async <T = any>(prompt: string, imageBase64: string | string[], timeoutMs = 28000): Promise<T> => {
  const client = getClient();
  if (!client) {
    throw new VisionError(
      'Máy chủ chưa cấu hình GEMINI_API_KEY nên không thể nhận diện ảnh. Vui lòng nhập tay hoặc liên hệ quản trị viên.',
      'AI_NOT_CONFIGURED',
      503
    );
  }

  // Nhiều ảnh (các trang của cùng một giấy tờ) được gửi chung trong một yêu cầu
  const images = Array.isArray(imageBase64) ? imageBase64 : [imageBase64];
  const imageParts = images.map(toInlineImagePart);
  let lastError: any = null;
  let quotaExceeded = false;

  // Model đầu (nhanh) bị 503 "high demand" thì thử lại 1 lần sau 1,5s — lỗi này thường hết rất nhanh,
  // còn chuyển ngay sang model dự phòng có thể phải chờ tới hết timeout
  const attempts = [VISION_MODELS[0], VISION_MODELS[0], ...VISION_MODELS.slice(1)];
  for (let i = 0; i < attempts.length; i++) {
    const model = attempts[i];
    if (i === 1 && !/503|UNAVAILABLE|overloaded|high demand/i.test(String(lastError?.message || ''))) continue;
    if (i === 1) await new Promise((r) => setTimeout(r, 1500));
    try {
      const response: any = await Promise.race([
        client.models.generateContent({
          model,
          contents: [{ role: 'user', parts: [{ text: prompt }, ...imageParts] }],
          config: { temperature: 0.1, responseMimeType: 'application/json' },
        }),
        new Promise((_, reject) => setTimeout(() => reject(new Error(`Timeout ${model}`)), timeoutMs)),
      ]);
      const parsed = extractJson<T>(response?.text || '');
      if (parsed) return parsed;
      lastError = new Error(`Model ${model} không trả về JSON hợp lệ`);
    } catch (err: any) {
      lastError = err;
      const msg = String(err?.message || '');
      if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) quotaExceeded = true;
      console.warn(`[Vision] ${model} lỗi:`, msg.slice(0, 200));
    }
  }

  if (quotaExceeded) {
    throw new VisionError('AI đã hết lượt sử dụng miễn phí, vui lòng thử lại sau ít phút hoặc nhập tay.', 'QUOTA_EXCEEDED', 429);
  }
  throw new VisionError(
    'AI không thể đọc được ảnh lúc này. Hãy chụp lại rõ nét, đủ sáng hoặc nhập tay.',
    'VISION_FAILED',
    502
  );
};
