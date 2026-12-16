import { GoogleGenAI } from '@google/genai';
import { VN_DATE_RULE, vnDatesInText } from '../utils/vnDate';
import fs from 'fs';
import path from 'path';
import { VisionError, runVisionJson, extractJson } from './geminiVision';
import { findSimilarFaq, rankKnowledgeDocs } from './embedding.service';
import { AIConversation } from '../models/AIConversation';

export { VisionError };

const isValidGeminiKey = (key?: string): boolean => {
  if (!key) return false;
  const trimmed = key.trim();
  return trimmed.length > 20;
};

const getAiClient = () => {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (isValidGeminiKey(key)) {
    return new GoogleGenAI({ apiKey: key });
  }
  return null;
};

const GEMINI_MODELS = ['gemini-flash-lite-latest', 'gemini-3.5-flash', 'gemini-flash-latest'];

export const callGemini = async (contents: any, config?: any) => {
  const client = getAiClient();
  if (!client) throw new Error('AI client not initialized');
  let lastError: any = null;
  for (const model of GEMINI_MODELS) {
    try {
      return await client.models.generateContent({
        model,
        contents,
        ...(config ? { config } : {}),
      });
    } catch (err: any) {
      lastError = err;
      // If 404 or 429 quota exhausted, try next model
      if (err?.message?.includes('429') || err?.message?.includes('404') || err?.message?.includes('503') || err?.message?.includes('UNAVAILABLE')) {
        continue;
      }
      throw err;
    }
  }
  throw lastError;
};

// Lấy tri thức y khoa chuẩn RAG từ file Vector Knowledge Base
const loadVectorKnowledgeBase = () => {
  try {
    const kbPath = path.join(__dirname, '../data/medical_vector_kb.json');
    if (fs.existsSync(kbPath)) {
      const data = fs.readFileSync(kbPath, 'utf8');
      return JSON.parse(data);
    }
  } catch (e) {}
  return [];
};

// Truy xuất tri thức RAG: chấm điểm độ trùng từ khoá (TF có trọng số tiêu đề), lấy tối đa 2 tài liệu liên quan nhất
const RAG_STOPWORDS = new Set(
  'có không được bị là và với của cho thì mà này kia nào gì sao thế như nên khi đang đã sẽ rồi hay hoặc các những một tôi bạn mình em anh chị ông bà ba mẹ bố con bé cần muốn hỏi giúp uống dùng thuốc ngày tuần tháng'.split(' ')
);

const ragTokens = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !RAG_STOPWORDS.has(w));

// Ngưỡng độ gần nghĩa (cosine) để coi tài liệu là liên quan — hiệu chỉnh trên bộ 40 câu hỏi đánh giá
const RAG_SEMANTIC_THRESHOLD = Number(process.env.RAG_SEMANTIC_THRESHOLD || '0.645');

const keywordRank = (query: string, kb: any[]) => {
  const qLower = query.toLowerCase();
  const qTokens = Array.from(new Set(ragTokens(query)));
  if (qTokens.length === 0) return [];
  return kb
    .map((doc: any) => {
      const title = String(doc.title || '').toLowerCase();
      const content = String(doc.content || '').toLowerCase();
      const titleTokens = new Set(ragTokens(title));
      const contentTokens = new Set(ragTokens(content));
      let score = String(doc.category || '') && qLower.includes(String(doc.category).toLowerCase()) ? 5 : 0;
      for (const t of qTokens) {
        if (titleTokens.has(t)) score += 3;
        else if (contentTokens.has(t)) score += 1;
      }
      return { doc, score };
    })
    .filter((x: any) => x.score >= 3)
    .sort((a: any, b: any) => b.score - a.score)
    .slice(0, 2);
};

/**
 * Truy xuất tri thức RAG:
 *  1. Tìm theo NGHĨA bằng embedding (Gemini Embedding mặc định, hoặc dịch vụ Hugging Face tự host) trên kho tri thức + FAQ.
 *  2. Embedding lỗi / chưa cấu hình → chấm điểm trùng TỪ KHOÁ như trước.
 * Đánh giá 40 câu hỏi: từ khoá đúng 80% (top-1), Gemini Embedding 97,5%.
 */
const retrieveRAGContext = async (query: string): Promise<string> => {
  const kb = loadVectorKnowledgeBase();
  if (!query.trim()) return '';

  let docs: { doc: any; score?: number }[] = [];
  let faqContext: string[] = [];
  try {
    const [semanticDocs, faqMatches] = await Promise.all([
      rankKnowledgeDocs(query, kb, 2, RAG_SEMANTIC_THRESHOLD),
      findSimilarFaq(query).catch(() => []),
    ]);
    docs = semanticDocs;
    faqContext = faqMatches.map(({ faq, score }) => `[FAQ tương tự ${Math.round(score * 100)}%: ${faq.question}]: ${faq.answer}`);
  } catch (error) {
    console.warn('Embedding không khả dụng, dùng RAG theo từ khoá:', (error as Error).message);
    docs = keywordRank(query, kb);
  }

  const keywordContext = docs.map(({ doc }: any) => `[Tri thức y tế: ${doc.title}]: ${doc.content}`);
  return [...faqContext, ...keywordContext].join('\n');
};

export interface AskAssistantParams {
  userId: string;
  familyMemberId?: string;
  question: string;
  presetIntent?: string;
}

export interface AskAssistantResult {
  answer: string;
  intent: string;
  isAiGenerated?: boolean;
  /** Nguồn dữ liệu / tri thức đã dùng để trả lời (hiển thị dưới câu trả lời) */
  sources?: string[];
  memberName?: string;
  isEmergency?: boolean;
}

const EMERGENCY_PATTERN =
  /(đau (thắt )?ngực|tức ngực|khó thở (dữ dội|nặng)|không thở được|méo miệng|yếu nửa người|liệt nửa người|nói ngọng đột ngột|bất tỉnh|ngất xỉu|co giật|nôn ra máu|ho ra máu|đi ngoài ra máu|tím tái|uống nhầm|ngộ độc|sốc phản vệ|sốt (cao )?40)/i;

/** Đoán ý định câu hỏi bằng luật từ khoá. */
const detectIntent = (q: string): string => {
  if (EMERGENCY_PATTERN.test(q)) return 'emergency';
  if (/xét nghiệm|men gan|\balt\b|\bast\b|cholesterol|triglycerid|hba1c|acid uric|creatinin|bạch cầu|tiểu cầu|\bldl\b|\bhdl\b/i.test(q)) return 'lab_analysis';
  if (/tiêm|vắc[\s-]?xin|vaccine|mũi (1|2|3|nhắc)|chích ngừa/i.test(q)) return 'vaccination';
  if (/thuốc|liều|uống chung|tương tác|tác dụng phụ|kháng sinh|viên|mg\b/i.test(q)) return 'medication';
  if (/tóm tắt|bệnh án|lịch sử khám|lần khám|chẩn đoán trước/i.test(q)) return 'record_summary';
  if (/xu hướng|huyết áp|đường huyết|nhịp tim|spo2|cân nặng|chỉ số|theo dõi|\d{2,3}\s*\/\s*\d{2,3}/i.test(q)) return 'vitals_trend';
  if (/bị |đau |sốt|ho |chóng mặt|buồn nôn|tiêu chảy|ngứa|mệt|mất ngủ|triệu chứng/i.test(q)) return 'symptom_check';
  return 'general_qa';
};

const INTENT_GUIDE: Record<string, string> = {
  lab_analysis: 'Giải thích từng chỉ số xét nghiệm người dùng nêu: ngưỡng bình thường, ý nghĩa khi cao/thấp, cần làm gì tiếp.',
  record_summary: 'Tóm tắt có cấu trúc từ dữ liệu bệnh án/thuốc/sinh hiệu trong hồ sơ, không bịa thông tin không có.',
  vitals_trend: 'Dựa vào số liệu xu hướng sinh hiệu 30 ngày trong hồ sơ để nhận xét, so với ngưỡng WHO/ADA.',
  medication: 'Đối chiếu với DANH SÁCH THUỐC ĐANG DÙNG và DỊ ỨNG trong hồ sơ; cảnh báo tương tác/trùng hoạt chất nếu có.',
  vaccination: 'Dựa vào sổ tiêm chủng trong hồ sơ (mũi sắp tới/đã tiêm); nêu khoảng cách giữa các mũi và thời gian bảo vệ.',
  symptom_check: 'Hỏi thêm nếu thiếu thông tin quan trọng, nêu dấu hiệu nguy hiểm cần đi khám ngay, gợi ý chuyên khoa phù hợp.',
  emergency: 'ĐÂY LÀ TÌNH HUỐNG CÓ THỂ NGUY CẤP: câu đầu tiên phải khuyên gọi 115 / đến cấp cứu ngay, sau đó hướng dẫn sơ cứu ngắn gọn.',
  general_qa: 'Trả lời ngắn gọn, thực tế, cá nhân hoá theo tuổi và bệnh nền trong hồ sơ.',
};

export const generateHealthAdvice = async ({
  userId,
  familyMemberId,
  question,
  presetIntent,
}: AskAssistantParams): Promise<AskAssistantResult> => {
  // presetIntent 'general_qa' là mặc định từ app → vẫn tự nhận diện để chọn đúng luồng
  const intent = presetIntent && presetIntent !== 'general_qa' ? presetIntent : detectIntent(question);
  const isEmergency = intent === 'emergency';

  // Medical Domain Guardrail: Kiểm tra xem câu hỏi có thuộc lĩnh vực Y tế hay không
  const nonMedicalPattern = /(viết code|lập trình|code python|javascript|html|css|c\+\+|giải toán|phương trình|chính trị|bầu cử|chứng khoán|tiền ảo|bitcoin|bóng đá|cá cược|ca sĩ|diễn viên|phim ảnh|bài thơ|truyện cười|chơi game|thời tiết ngày mai|tử vi|bói toán)/i;
  const guardrailRefusalMessage = `Chào bạn, tôi là Trợ lý Sức khỏe Gia đình AI chuyên biệt về Y tế. Tôi chỉ hỗ trợ giải đáp các thắc mắc về sức khỏe, chỉ số sinh hiệu, đơn thuốc và tiêm chủng. Bạn vui lòng đặt câu hỏi liên quan đến sức khỏe để tôi có thể hỗ trợ tốt nhất nhé! 🩺`;
  if (!isEmergency && nonMedicalPattern.test(question)) {
    return { answer: guardrailRefusalMessage, intent: 'guardrail_refused', isAiGenerated: true, sources: [] };
  }

  // 1. Ngữ cảnh sức khỏe của thành viên: hồ sơ, dị ứng, thuốc đang dùng, bệnh án, tiêm chủng, xu hướng sinh hiệu, tuân thủ
  let healthContext = 'Người dùng chưa chọn thành viên — chưa có dữ liệu hồ sơ cá nhân.';
  let memberName: string | undefined;
  const sources: string[] = [];
  if (familyMemberId) {
    try {
      const { buildMemberHealthContext } = await import('./healthInsights.service');
      const ctx = await buildMemberHealthContext(familyMemberId);
      healthContext = ctx.text;
      memberName = ctx.memberName;
      sources.push(...ctx.sources);
    } catch (e) {
      console.warn('Không lấy được ngữ cảnh sức khỏe:', (e as Error).message);
    }
  }

  // 2. Kiểm tra tương tác giữa thuốc được hỏi và thuốc đang dùng (cơ sở dữ liệu cục bộ, không cần AI)
  let interactionNote = '';
  if (intent === 'medication' && familyMemberId) {
    const currentMeds = (healthContext.match(/Thuốc đang dùng: (.*)\./)?.[1] || '')
      .split(';')
      .map((s) => s.replace(/\(.*\)/, '').trim())
      .filter((s) => s && !/không có lịch/i.test(s));
    const mentioned = question.match(/[A-ZĐ][\p{L}\d-]+(?:\s\d+\s?mg)?/gu) || [];
    const pairs = checkDrugInteractionsLocal([...currentMeds, ...mentioned]);
    if (pairs.length) {
      interactionNote = `CẢNH BÁO TƯƠNG TÁC (từ cơ sở dữ liệu app): ${pairs
        .slice(0, 3)
        .map((p) => `${p.drugs.join(' + ')} — ${p.warning}`)
        .join(' | ')}`;
      sources.push('Cơ sở dữ liệu tương tác thuốc');
    }
  }

  // 3. Tri thức y khoa RAG
  const ragTriThuc = await retrieveRAGContext(question);
  if (ragTriThuc) {
    const titles = Array.from(ragTriThuc.matchAll(/\[Tri thức y tế: ([^\]]+)\]/g)).map((m) => m[1]);
    sources.push(...titles.map((t) => `Tri thức: ${t}`));
    const faqs = Array.from(ragTriThuc.matchAll(/\[FAQ tương tự [^\]]+: ([^\]]+)\]/g)).map((m) => m[1]);
    sources.push(...faqs.map((q) => `FAQ: ${q}`));
  }

  // 4. Lịch sử hội thoại gần nhất (giúp hỏi tiếp "còn thuốc đó thì sao?")
  let historyText = '';
  try {
    historyText = (await AIConversation.findRecent(userId))
      .map((h) => `${h.getRole() === 'user' ? 'Người dùng' : 'Trợ lý'}: ${h.getContent().slice(0, 400)}`)
      .join('\n');
  } catch {}

  let replyText = '';
  let isAiGenerated = false;

  if (getAiClient()) {
    try {
      const systemInstruction = `
Bạn là Trợ lý Sức khỏe Gia đình AI, tư vấn y tế cho các thành viên trong một gia đình Việt Nam.

QUY TẮC BẮT BUỘC:
1. Chỉ trả lời chủ đề y tế, sức khỏe, thuốc, sinh hiệu, tiêm chủng, dinh dưỡng, chăm sóc người bệnh. Câu hỏi ngoài ngành → trả lời nguyên văn: "${guardrailRefusalMessage}"
2. Cá nhân hoá theo HỒ SƠ SỨC KHỎE bên dưới (tuổi, bệnh nền, dị ứng, thuốc đang dùng, sinh hiệu, tiêm chủng). Khi dùng dữ liệu hồ sơ hãy nói rõ (VD "Theo số đo 30 ngày qua của ${memberName || 'bạn'}...").
3. KHÔNG bịa số liệu, thuốc hay chẩn đoán không có trong hồ sơ. Thiếu dữ liệu thì nói rõ và gợi ý đo/ghi nhận thêm.
4. Không kê đơn hay tự ý đổi liều; luôn nhắc tham khảo bác sĩ khi cần.
5. Trình bày tiếng Việt rõ ràng, ngắn gọn (tối đa ~180 từ), dùng gạch đầu dòng "•", không dùng tiêu đề markdown (#) hay bảng. Xưng "tôi", gọi người dùng là "bạn"; khi nói về thành viên trong hồ sơ thì gọi bằng họ tên, không tự đoán vai vế (chú/bác/anh/chị).
6. Kết thúc bằng: "⚠️ Thông tin chỉ mang tính tham khảo, không thay thế chẩn đoán của bác sĩ."
7. ${VN_DATE_RULE}
Hướng dẫn cho loại câu hỏi "${intent}": ${INTENT_GUIDE[intent] || INTENT_GUIDE.general_qa}
`;

      const prompt = [
        `HỒ SƠ SỨC KHỎE:\n${healthContext}`,
        interactionNote ? interactionNote : '',
        ragTriThuc ? `TRI THỨC Y KHOA THAM KHẢO:\n${ragTriThuc}` : '',
        historyText ? `HỘI THOẠI GẦN ĐÂY:\n${historyText}` : '',
        `CÂU HỎI MỚI: "${question}"`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const response = await callGemini(prompt, { systemInstruction, temperature: 0.3 });
      replyText = (response.text || '').trim();
      isAiGenerated = Boolean(replyText);
    } catch (error) {
      console.warn('Lỗi gọi Gemini API, chuyển sang chế độ tư vấn theo luật:', (error as Error).message);
    }
  }

  if (!replyText) {
    const lines: string[] = [];
    if (isEmergency) {
      lines.push('🚨 Đây có thể là tình huống cấp cứu. Hãy gọi ngay 115 hoặc đưa người bệnh đến cơ sở y tế gần nhất, không tự lái xe.');
    }
    lines.push(`Câu hỏi: "${question}"`);
    if (familyMemberId) lines.push(`\nThông tin hồ sơ đang có:\n${healthContext}`);
    if (interactionNote) lines.push(`\n${interactionNote}`);
    if (ragTriThuc) lines.push(`\n${ragTriThuc}`);
    lines.push('\n• Trợ lý AI tạm thời chưa kết nối được mô hình ngôn ngữ, thông tin trên được tổng hợp từ hồ sơ và kho tri thức của ứng dụng.');
    lines.push('• Nếu sốt cao kéo dài, đau ngực, khó thở hoặc huyết áp ≥ 180/120 mmHg, hãy đi khám ngay.');
    lines.push('\n⚠️ Thông tin chỉ mang tính tham khảo, không thay thế chẩn đoán của bác sĩ.');
    replyText = lines.join('\n');
  } else if (isEmergency && !/115|cấp cứu/i.test(replyText.slice(0, 200))) {
    replyText = `🚨 Có thể là tình huống cấp cứu — hãy gọi 115 hoặc đến cơ sở y tế gần nhất ngay.\n\n${replyText}`;
  }

  try {
    await AIConversation.saveTurn(userId, question, vnDatesInText(replyText), intent);
  } catch (e) {}

  return { answer: vnDatesInText(replyText), intent, isAiGenerated, sources: Array.from(new Set(sources)), memberName, isEmergency };
};

/**
 * Tư vấn y tế từ ảnh người dùng chụp hoặc gửi (vết thương, da, thuốc, phiếu xét nghiệm, đơn thuốc...).
 * Gemini đọc ảnh kèm hồ sơ sức khoẻ của thành viên để đưa ra khuyến nghị cá nhân hoá.
 */
export const generateImageHealthAdvice = async ({
  userId,
  familyMemberId,
  question,
  imageBase64,
}: {
  userId: string;
  familyMemberId?: string;
  question?: string;
  imageBase64: string;
}): Promise<AskAssistantResult> => {
  const intent = 'image_advice';
  const userQuestion = (question || '').trim() || 'Hãy xem ảnh này và tư vấn giúp tôi.';

  let healthContext = 'Người dùng chưa chọn thành viên — chưa có dữ liệu hồ sơ cá nhân.';
  let memberName: string | undefined;
  const sources: string[] = ['Ảnh người dùng gửi'];
  if (familyMemberId) {
    try {
      const { buildMemberHealthContext } = await import('./healthInsights.service');
      const ctx = await buildMemberHealthContext(familyMemberId);
      healthContext = ctx.text;
      memberName = ctx.memberName;
      sources.push(...ctx.sources);
    } catch (e) {
      console.warn('Không lấy được ngữ cảnh sức khỏe:', (e as Error).message);
    }
  }

  const mimeMatch = imageBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const data = imageBase64.replace(/^data:[^;]+;base64,/, '');

  let replyText = '';
  let isAiGenerated = false;
  if (getAiClient()) {
    const systemInstruction = `
Bạn là Trợ lý Sức khỏe Gia đình AI. Người dùng gửi một bức ảnh liên quan đến sức khỏe để xin khuyến nghị và tư vấn.

QUY TẮC BẮT BUỘC:
1. Mô tả ngắn những gì quan sát được trong ảnh liên quan đến sức khỏe (ví dụ vết thương, mẩn da, sưng, vỏ hộp thuốc, đơn thuốc, phiếu xét nghiệm, chỉ số máy đo, món ăn).
2. Nếu là đơn thuốc, hộp thuốc: nêu tên thuốc, công dụng chính, lưu ý khi dùng; đối chiếu với THUỐC ĐANG DÙNG và DỊ ỨNG trong hồ sơ để cảnh báo trùng hoạt chất hoặc dị ứng.
3. Nếu là phiếu xét nghiệm, máy đo: đọc các chỉ số, so với ngưỡng bình thường, giải thích chỉ số bất thường.
4. Nếu là triệu chứng trên cơ thể: nêu các khả năng thường gặp (không khẳng định chẩn đoán), cách chăm sóc tại nhà an toàn, và DẤU HIỆU CẦN ĐI KHÁM NGAY; gợi ý chuyên khoa phù hợp.
5. Nếu ảnh cho thấy tình huống nguy cấp (chảy máu nhiều, bỏng rộng, vết thương sâu, phản vệ, tím tái...) thì câu đầu tiên phải khuyên gọi 115 hoặc đến cấp cứu ngay.
6. Ảnh mờ, không rõ hoặc không liên quan sức khỏe: nói rõ và đề nghị chụp lại (đủ sáng, cận cảnh, rõ chữ).
7. Cá nhân hoá theo HỒ SƠ SỨC KHỎE (tuổi, bệnh nền, dị ứng, thuốc). Không bịa thông tin không thấy trong ảnh hay hồ sơ. Không kê đơn hay đổi liều.
8. Trình bày tiếng Việt, ngắn gọn (tối đa ~220 từ), dùng gạch đầu dòng "•", không dùng tiêu đề markdown (#) hay bảng. Xưng "tôi", gọi người dùng là "bạn".
9. Kết thúc bằng: "⚠️ Thông tin chỉ mang tính tham khảo, không thay thế chẩn đoán của bác sĩ."
10. ${VN_DATE_RULE}
`;
    const prompt = [`HỒ SƠ SỨC KHỎE${memberName ? ` CỦA ${memberName}` : ''}:\n${healthContext}`, `CÂU HỎI KÈM ẢNH: "${userQuestion}"`].join('\n\n');
    try {
      const response = await callGemini(
        [{ role: 'user', parts: [{ text: prompt }, { inlineData: { mimeType, data } }] }],
        { systemInstruction, temperature: 0.3 }
      );
      replyText = (response.text || '').trim();
      isAiGenerated = Boolean(replyText);
    } catch (error) {
      console.warn('Lỗi Gemini khi phân tích ảnh:', (error as Error).message);
    }
  }

  if (!replyText) {
    replyText = [
      'Hiện tôi chưa phân tích được bức ảnh này do Trợ lý AI tạm thời không kết nối được. Bạn vui lòng thử lại sau ít phút.',
      '• Nếu có chảy máu nhiều, khó thở, sưng mặt môi, sốt cao hoặc đau dữ dội, hãy đến cơ sở y tế hoặc gọi 115 ngay.',
      '\n⚠️ Thông tin chỉ mang tính tham khảo, không thay thế chẩn đoán của bác sĩ.',
    ].join('\n');
  }
  const isEmergency = /115|cấp cứu ngay/i.test(replyText.slice(0, 160));

  try {
    await AIConversation.saveTurn(userId, `📷 Ảnh: ${userQuestion}`, vnDatesInText(replyText), intent);
  } catch (e) {}

  return { answer: vnDatesInText(replyText), intent, isAiGenerated, sources, memberName, isEmergency };
};

// OCR Vision Multimodal: nhận diện LOẠI giấy tờ y tế rồi chỉ bóc tách nhóm trường của loại đó
export interface OCRScanParams {
  imageBase64?: string;
  /** Nhiều trang của cùng một giấy tờ (VD phiếu khám định kỳ, kết quả xét nghiệm nhiều tờ) */
  images?: string[];
  imageUrl?: string;
  /** Gợi ý loại giấy tờ từ người dùng; 'auto' (mặc định) = để AI tự nhận diện */
  documentType?: 'auto' | 'exam' | 'periodic' | 'prescription' | 'lab_test' | 'discharge' | 'vaccination' | 'medical_record';
}

export type ScannedDocumentType = 'exam' | 'periodic' | 'prescription' | 'lab_test' | 'discharge' | 'vaccination';

const DOC_TYPE_TO_RECORD_TYPE: Record<ScannedDocumentType, string> = {
  exam: 'new_exam',
  periodic: 'periodic_exam',
  prescription: 'new_exam',
  lab_test: 'lab_test',
  discharge: 'inpatient',
  vaccination: 'vaccination',
};

export const DOC_TYPE_LABELS: Record<ScannedDocumentType, string> = {
  exam: 'Phiếu khám / Sổ khám bệnh',
  periodic: 'Phiếu khám sức khỏe định kỳ',
  prescription: 'Đơn thuốc',
  lab_test: 'Phiếu kết quả xét nghiệm',
  discharge: 'Giấy ra viện',
  vaccination: 'Phiếu tiêm chủng',
};

const t = (v: any, max = 300): string | undefined => {
  if (v === undefined || v === null) return undefined;
  const s = String(v).replace(/\s+/g, ' ').trim();
  if (!s || /^(null|undefined|none|n\/a|không có|không rõ|-)$/i.test(s)) return undefined;
  return s.slice(0, max);
};
const d = (v: any): string | undefined => {
  const s = t(v, 10);
  return s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s).getTime()) ? s : undefined;
};
const n = (v: any, min: number, max: number): number | undefined => {
  if (v === undefined || v === null || v === '') return undefined;
  const x = Number(String(v).replace(',', '.'));
  return Number.isFinite(x) && x >= min && x <= max ? x : undefined;
};

/** Chuẩn hoá kết quả AI theo đúng loại giấy tờ; bỏ trường không thuộc loại đó */
export const normalizeScannedDocument = (raw: any, hint?: OCRScanParams['documentType']) => {
  const types: ScannedDocumentType[] = ['exam', 'periodic', 'prescription', 'lab_test', 'discharge', 'vaccination'];
  let docType: ScannedDocumentType = types.includes(raw?.documentType) ? raw.documentType : 'exam';
  if (hint && hint !== 'auto' && hint !== 'medical_record' && types.includes(hint as ScannedDocumentType) && !types.includes(raw?.documentType)) {
    docType = hint as ScannedDocumentType;
  }

  const icd = String(raw?.icdCode || '').toUpperCase().replace(/\s+/g, '').match(/^[A-Z]\d{2}(\.\d{1,2})?/)?.[0];
  const out: any = {
    documentType: docType,
    documentTypeLabel: DOC_TYPE_LABELS[docType],
    recordType: raw?.isFollowUpVisit === true && (docType === 'exam' || docType === 'prescription') ? 're_exam' : DOC_TYPE_TO_RECORD_TYPE[docType],
    medicalFacility: t(raw?.medicalFacility, 255),
    department: t(raw?.department, 150),
    doctorName: t(raw?.doctorName, 150),
    examinationDate: d(raw?.examinationDate),
    preliminaryDiagnosis: t(raw?.diagnosis, 500),
    icdCode: icd,
    doctorConclusion: t(raw?.doctorAdvice, 1000),
    followUpDate: d(raw?.followUpDate),
  };

  const meds = (Array.isArray(raw?.medications) ? raw.medications : [])
    .map((m: any) => ({ name: t(m?.name, 150), totalQuantity: t(m?.quantity, 100) || '', usageInstructions: t(m?.usage, 500) || '' }))
    .filter((m: any) => m.name && m.name.length >= 2);

  if (docType === 'exam' || docType === 'prescription') {
    out.reasonForVisit = t(raw?.reasonForVisit, 500);
    const v = raw?.visitVitals || {};
    const vitals = {
      pulse: n(v.pulse, 20, 250),
      systolicBp: n(v.systolicBp, 50, 260),
      diastolicBp: n(v.diastolicBp, 30, 180),
      temperature: n(v.temperature, 30, 45),
      weight: n(v.weight, 0.5, 400),
      spo2: n(v.spo2, 50, 100),
    };
    if (Object.values(vitals).some((x) => x !== undefined)) out.visitVitals = vitals;
    out.medications = meds;
  } else if (docType === 'periodic') {
    // Khám sức khỏe định kỳ: sinh hiệu + các chỉ số xét nghiệm kèm theo + kết luận phân loại sức khỏe
    out.reasonForVisit = t(raw?.reasonForVisit, 500) || 'Khám sức khỏe định kỳ';
    const v = raw?.visitVitals || {};
    const vitals = {
      pulse: n(v.pulse, 20, 250),
      systolicBp: n(v.systolicBp, 50, 260),
      diastolicBp: n(v.diastolicBp, 30, 180),
      temperature: n(v.temperature, 30, 45),
      weight: n(v.weight, 0.5, 400),
      spo2: n(v.spo2, 50, 100),
    };
    if (Object.values(vitals).some((x) => x !== undefined)) out.visitVitals = vitals;
    out.labResults = (Array.isArray(raw?.labResults) ? raw.labResults : [])
      .map((r: any) => ({
        testName: t(r?.testName, 150),
        resultValue: t(r?.value, 50),
        unit: t(r?.unit, 30),
        referenceRange: t(r?.referenceRange, 80),
      }))
      .filter((r: any) => r.testName && r.resultValue)
      .slice(0, 60);
  } else if (docType === 'lab_test') {
    out.labResults = (Array.isArray(raw?.labResults) ? raw.labResults : [])
      .map((r: any) => ({
        testName: t(r?.testName, 150),
        resultValue: t(r?.value, 50),
        unit: t(r?.unit, 30),
        referenceRange: t(r?.referenceRange, 80),
      }))
      .filter((r: any) => r.testName && r.resultValue)
      .slice(0, 60);
    out.reasonForVisit = t(raw?.reasonForVisit, 500) || (out.labResults.length ? `Xét nghiệm ${out.labResults.slice(0, 3).map((r: any) => r.testName).join(', ')}${out.labResults.length > 3 ? '…' : ''}` : 'Xét nghiệm');
  } else if (docType === 'discharge') {
    out.admissionDate = d(raw?.admissionDate);
    out.dischargeDate = d(raw?.dischargeDate);
    out.treatmentMethod = t(raw?.treatmentMethod, 1000);
    out.reasonForVisit = t(raw?.reasonForVisit, 500) || 'Điều trị nội trú';
    out.examinationDate = out.examinationDate || out.admissionDate;
    out.medications = meds;
  } else if (docType === 'vaccination') {
    const vac = raw?.vaccine || {};
    out.vaccine = {
      name: t(vac.name, 150),
      disease: t(vac.disease, 255),
      doseOrder: n(vac.doseOrder, 1, 10),
      lotNumber: t(vac.lotNumber, 50),
    };
    out.reasonForVisit = out.vaccine.name ? `Tiêm ${out.vaccine.name}${out.vaccine.doseOrder ? ` - mũi ${out.vaccine.doseOrder}` : ''}` : 'Tiêm chủng';
    delete out.preliminaryDiagnosis;
    delete out.icdCode;
  }
  return out;
};

const DOCUMENT_SCAN_PROMPT = `
Bạn là chuyên gia đọc giấy tờ y tế Việt Nam (chữ in và chữ viết tay). Đọc KỸ ảnh và:

BƯỚC 1 - Nhận diện "documentType" (chọn 1):
- "exam": phiếu khám bệnh, sổ khám bệnh, phiếu chỉ định khám, tóm tắt bệnh án ngoại trú
- "periodic": phiếu / sổ khám sức khỏe định kỳ, khám sức khỏe tổng quát, khám sức khỏe đi làm (có sinh hiệu, khám các chuyên khoa, xét nghiệm kèm theo, phân loại sức khỏe)
- "prescription": đơn thuốc (có danh sách thuốc, số lượng, cách dùng)
- "lab_test": phiếu kết quả xét nghiệm (máu, nước tiểu, sinh hóa, huyết học...) có bảng chỉ số
- "discharge": giấy ra viện / tóm tắt hồ sơ bệnh án nội trú (có ngày vào viện, ra viện)
- "vaccination": phiếu tiêm chủng / giấy xác nhận tiêm

BƯỚC 2 - Chỉ trích xuất các trường của loại đó, giữ nguyên nội dung như trong ảnh. TUYỆT ĐỐI không bịa; trường không có trong ảnh để null.

Trường chung (mọi loại):
- "medicalFacility": tên bệnh viện / phòng khám / trung tâm tiêm chủng
- "department": khoa / phòng khám (VD "Khoa Tim mạch", "Phòng khám Nội 3")
- "doctorName": họ tên bác sĩ / người ký
- "examinationDate": ngày khám / ngày lấy mẫu / ngày tiêm, dạng YYYY-MM-DD
- "diagnosis": chẩn đoán (không kèm mã)
- "icdCode": mã ICD-10 nếu có ghi (VD "I10", "E11.9", "J02")
- "doctorAdvice": lời dặn / hướng điều trị / kết luận của bác sĩ
- "followUpDate": ngày hẹn tái khám, dạng YYYY-MM-DD (nếu ghi "tái khám sau N ngày" thì tính từ examinationDate)

Theo loại:
- exam / prescription: "reasonForVisit" (lý do khám / triệu chứng), "isFollowUpVisit" (true nếu là lần tái khám),
  "visitVitals": {"pulse","systolicBp","diastolicBp","temperature","weight","spo2"} (số, đọc từ phần sinh hiệu nếu có),
  "medications": [{"name": tên thuốc + hàm lượng, "quantity": tổng số lượng kèm đơn vị, "usage": cách dùng, giữ nguyên lượng mỗi lần/mỗi buổi như trong đơn, VD "Sáng 1 viên, tối 1 viên sau ăn" hoặc "1 sáng 1 tối"}]
- periodic: "reasonForVisit", "visitVitals" như trên (thêm cân nặng), "labResults" như lab_test (mọi chỉ số xét nghiệm kèm theo), "diagnosis" = kết luận / phân loại sức khỏe, "doctorAdvice" = đề nghị của bác sĩ
- lab_test: "labResults": [{"testName": tên chỉ số, "value": kết quả (chỉ số, giữ dấu thập phân), "unit": đơn vị, "referenceRange": khoảng tham chiếu / trị số bình thường như ghi trong phiếu}]
- discharge: "admissionDate", "dischargeDate" (YYYY-MM-DD), "reasonForVisit" (lý do vào viện), "treatmentMethod" (phương pháp điều trị), "medications" như trên (thuốc ra viện)
- vaccination: "vaccine": {"name": tên vắc-xin, "disease": bệnh phòng ngừa, "doseOrder": mũi thứ mấy (số), "lotNumber": số lô}

Bỏ qua: họ tên/địa chỉ/số thẻ BHYT của người bệnh, chữ ký, con dấu, tổng tiền.
Nếu ảnh không phải giấy tờ y tế, trả {"documentType": null}.

Chỉ trả về JSON:
{"documentType":"...","medicalFacility":null,"department":null,"doctorName":null,"examinationDate":null,"diagnosis":null,"icdCode":null,"doctorAdvice":null,"followUpDate":null,
 "reasonForVisit":null,"isFollowUpVisit":false,"visitVitals":null,"medications":[],"labResults":[],"admissionDate":null,"dischargeDate":null,"treatmentMethod":null,"vaccine":null}`;

export const MAX_SCAN_PAGES = 6;

export const scanMedicalDocumentImage = async ({ imageBase64, images, imageUrl, documentType = 'auto' }: OCRScanParams) => {
  const pages = (Array.isArray(images) ? images : [])
    .filter((x) => typeof x === 'string' && x.length > 100)
    .slice(0, MAX_SCAN_PAGES);
  if (pages.length === 0 && imageBase64 && imageBase64 !== 'simulated_ocr_base64_data') pages.push(imageBase64);
  const isSampleRequest = pages.length === 0;
  if (isSampleRequest) {
    if (imageUrl) {
      throw new VisionError('Vui lòng gửi ảnh dạng base64 để AI nhận diện giấy tờ.', 'IMAGE_REQUIRED', 400);
    }
    return {
      ...normalizeScannedDocument({
        documentType: 'lab_test',
        medicalFacility: 'Bệnh viện Bạch Mai',
        department: 'Khoa Sinh hóa',
        examinationDate: new Date().toISOString().split('T')[0],
        diagnosis: 'Đái tháo đường type 2, rối loạn lipid máu',
        icdCode: 'E11',
        doctorAdvice: 'Kiểm soát chế độ ăn, tái khám nội tiết',
        labResults: [
          { testName: 'Glucose (đói)', value: '7.4', unit: 'mmol/L', referenceRange: '3.9 - 6.4' },
          { testName: 'HbA1c', value: '7.1', unit: '%', referenceRange: '4.0 - 6.0' },
          { testName: 'LDL-Cholesterol', value: '4.1', unit: 'mmol/L', referenceRange: '< 3.4' },
          { testName: 'Creatinin', value: '88', unit: 'µmol/L', referenceRange: '62 - 106' },
        ],
      }),
      isSample: true,
    };
  }

  const hint =
    documentType && documentType !== 'auto' && documentType !== 'medical_record'
      ? `\nGợi ý từ người dùng: đây có thể là "${documentType}" — vẫn ưu tiên nội dung thực tế trong ảnh.`
      : '';
  const multiPage =
    pages.length > 1
      ? `\nCó ${pages.length} ảnh: đây là các trang của CÙNG MỘT giấy tờ / bộ kết quả, theo thứ tự. Gộp thông tin của tất cả các trang vào MỘT kết quả duy nhất (liệt kê đủ mọi chỉ số xét nghiệm và mọi thuốc ở tất cả các trang, không lặp lại).`
      : '';
  const parsed: any = await runVisionJson(
    DOCUMENT_SCAN_PROMPT + hint + multiPage,
    pages.length > 1 ? pages : pages[0],
    28000 + (pages.length - 1) * 12000
  );
  if (!parsed || !parsed.documentType) {
    throw new VisionError('Ảnh không giống giấy tờ y tế hoặc không đọc được. Hãy chụp rõ nét, đủ sáng và thẳng góc.', 'NO_CONTENT_FOUND', 422);
  }

  const result = normalizeScannedDocument(parsed, documentType);
  const hasContent =
    result.medicalFacility || result.preliminaryDiagnosis || result.doctorConclusion ||
    result.medications?.length || result.labResults?.length || result.vaccine?.name;
  if (!hasContent) {
    throw new VisionError('Không đọc được nội dung y tế trong ảnh. Hãy chụp rõ nét, đủ sáng và thẳng góc.', 'NO_CONTENT_FOUND', 422);
  }
  return result;
};

// ==============================================================================
// BIG UPDATE: CẢNH BÁO TƯƠNG TÁC THUỐC TỰ ĐỘNG (DRUG-DRUG INTERACTION CHECKER)
// ==============================================================================
export interface DrugInteractionPair {
  drugs: string[];
  severity: 'moderate' | 'severe' | 'critical';
  warning: string;
  advice: string;
  source: 'rule' | 'duplicate' | 'ai';
}

export interface DrugInteractionResult {
  hasInteraction: boolean;
  severity: 'none' | 'moderate' | 'severe' | 'critical';
  conflictingDrugs: string[];
  warningMessage: string;
  clinicalAdvice: string;
  interactions?: DrugInteractionPair[];
}

// Nhóm hoạt chất (kèm tên biệt dược phổ biến tại Việt Nam) dùng để so khớp tên thuốc người dùng nhập
const DRUG_GROUPS: Record<string, { label: string; aliases: string[] }> = {
  paracetamol: {
    label: 'Paracetamol (Acetaminophen)',
    aliases: ['paracetamol', 'acetaminophen', 'panadol', 'tylenol', 'efferalgan', 'hapacol', 'partamol', 'decolgen', 'tiffy', 'coldacmin', 'ameflu', 'babycanyl'],
  },
  aspirin: { label: 'Aspirin', aliases: ['aspirin', 'aspegic', 'acetylsalicylic', 'aspilets', 'aspirin 81'] },
  nsaid: {
    label: 'NSAID (giảm đau kháng viêm)',
    aliases: ['ibuprofen', 'gofen', 'advil', 'brufen', 'diclofenac', 'voltaren', 'meloxicam', 'mobic', 'naproxen', 'piroxicam', 'celecoxib', 'celebrex', 'etoricoxib', 'arcoxia', 'ketoprofen', 'ketorolac'],
  },
  warfarin: { label: 'Thuốc chống đông kháng vitamin K', aliases: ['warfarin', 'coumadin', 'sintrom', 'acenocoumarol'] },
  doac: { label: 'Thuốc chống đông thế hệ mới', aliases: ['rivaroxaban', 'xarelto', 'apixaban', 'eliquis', 'dabigatran', 'pradaxa'] },
  clopidogrel: { label: 'Clopidogrel', aliases: ['clopidogrel', 'plavix', 'pidogrel'] },
  ppi_cyp2c19: { label: 'Omeprazole/Esomeprazole', aliases: ['omeprazole', 'esomeprazole', 'nexium', 'losec'] },
  acei_arb: {
    label: 'Thuốc huyết áp nhóm ức chế men chuyển / chẹn thụ thể',
    aliases: ['lisinopril', 'enalapril', 'perindopril', 'coversyl', 'captopril', 'ramipril', 'losartan', 'cozaar', 'valsartan', 'diovan', 'telmisartan', 'micardis', 'irbesartan', 'aprovel'],
  },
  k_sparing: { label: 'Lợi tiểu giữ kali / bổ sung kali', aliases: ['spironolactone', 'verospiron', 'aldactone', 'eplerenone', 'kali clorid', 'kaleorid', 'potassium chloride'] },
  metformin: { label: 'Metformin', aliases: ['metformin', 'glucophage', 'panfor', 'glumeform'] },
  contrast: { label: 'Thuốc cản quang', aliases: ['contrast', 'cản quang', 'iod', 'omnipaque', 'ultravist'] },
  statin_cyp3a4: { label: 'Statin (Simvastatin/Atorvastatin)', aliases: ['simvastatin', 'zocor', 'atorvastatin', 'lipitor', 'lovastatin'] },
  macrolide: { label: 'Kháng sinh Macrolid', aliases: ['clarithromycin', 'klacid', 'erythromycin'] },
  azole: { label: 'Kháng nấm nhóm azol', aliases: ['ketoconazole', 'itraconazole', 'fluconazole', 'diflucan'] },
  fluoroquinolone: { label: 'Kháng sinh Quinolon', aliases: ['ciprofloxacin', 'ciprobay', 'levofloxacin', 'tavanic', 'moxifloxacin', 'ofloxacin'] },
  antacid_mineral: { label: 'Thuốc kháng acid / Canxi / Sắt / Magie', aliases: ['antacid', 'maalox', 'phosphalugel', 'gaviscon', 'calcium', 'canxi', 'calci', 'ferrous', 'sắt', 'tardyferon', 'magnesium', 'magie'] },
  ssri: { label: 'Thuốc chống trầm cảm SSRI', aliases: ['sertraline', 'zoloft', 'fluoxetine', 'prozac', 'paroxetine', 'escitalopram', 'citalopram'] },
  tramadol: { label: 'Tramadol', aliases: ['tramadol', 'ultracet', 'tramadol/paracetamol'] },
  benzodiazepine: { label: 'Thuốc an thần Benzodiazepin', aliases: ['diazepam', 'seduxen', 'alprazolam', 'xanax', 'lorazepam', 'bromazepam', 'lexomil'] },
  opioid: { label: 'Thuốc giảm đau Opioid', aliases: ['morphine', 'codeine', 'oxycodone', 'fentanyl', 'terpin codein', 'terpincodein'] },
  methotrexate: { label: 'Methotrexate', aliases: ['methotrexate'] },
  digoxin: { label: 'Digoxin', aliases: ['digoxin'] },
  amiodarone: { label: 'Amiodarone', aliases: ['amiodarone', 'cordarone'] },
  sildenafil: { label: 'Sildenafil/Tadalafil', aliases: ['sildenafil', 'viagra', 'tadalafil', 'cialis'] },
  nitrate: { label: 'Nitrat (giãn mạch vành)', aliases: ['nitroglycerin', 'isosorbide', 'imdur', 'nitromint'] },
  levothyroxine: { label: 'Levothyroxine', aliases: ['levothyroxine', 'levothyrox', 'berlthyrox'] },
  allopurinol: { label: 'Allopurinol', aliases: ['allopurinol', 'zyloric', 'milurit'] },
  sulfonylurea: { label: 'Thuốc hạ đường huyết Sulfonylurea', aliases: ['gliclazide', 'diamicron', 'glimepiride', 'amaryl', 'glibenclamide'] },
  insulin: { label: 'Insulin', aliases: ['insulin', 'mixtard', 'lantus', 'novomix'] },
  beta_blocker: { label: 'Thuốc chẹn beta', aliases: ['bisoprolol', 'concor', 'metoprolol', 'betaloc', 'propranolol', 'atenolol', 'carvedilol'] },
};

const INTERACTION_RULES: { groups: [string, string]; severity: 'moderate' | 'severe' | 'critical'; warning: string; advice: string }[] = [
  { groups: ['aspirin', 'warfarin'], severity: 'critical', warning: 'Tăng nguy cơ xuất huyết nghiêm trọng (xuất huyết tiêu hoá, xuất huyết não).', advice: 'Không tự ý dùng chung. Chỉ phối hợp khi bác sĩ chỉ định và theo dõi INR sát sao.' },
  { groups: ['nsaid', 'warfarin'], severity: 'critical', warning: 'NSAID làm tăng mạnh nguy cơ chảy máu khi dùng cùng thuốc chống đông.', advice: 'Tránh phối hợp. Có thể dùng Paracetamol giảm đau thay thế (hỏi ý kiến bác sĩ).' },
  { groups: ['nsaid', 'doac'], severity: 'severe', warning: 'Tăng nguy cơ xuất huyết khi dùng NSAID cùng thuốc chống đông thế hệ mới.', advice: 'Hạn chế dùng NSAID, ưu tiên Paracetamol và báo bác sĩ.' },
  { groups: ['aspirin', 'doac'], severity: 'severe', warning: 'Tăng nguy cơ chảy máu khi phối hợp Aspirin với thuốc chống đông.', advice: 'Chỉ dùng chung khi có chỉ định của bác sĩ tim mạch.' },
  { groups: ['clopidogrel', 'warfarin'], severity: 'critical', warning: 'Phối hợp kháng tiểu cầu và chống đông làm tăng nguy cơ xuất huyết.', advice: 'Cần theo dõi chặt chẽ dưới chỉ định bác sĩ.' },
  { groups: ['nsaid', 'aspirin'], severity: 'moderate', warning: 'NSAID làm giảm tác dụng bảo vệ tim mạch của Aspirin liều thấp và tăng nguy cơ loét dạ dày.', advice: 'Uống Ibuprofen cách Aspirin ít nhất 2–4 giờ hoặc dùng Paracetamol thay thế.' },
  { groups: ['nsaid', 'acei_arb'], severity: 'moderate', warning: 'NSAID làm giảm tác dụng hạ áp và có thể gây suy giảm chức năng thận.', advice: 'Theo dõi huyết áp, chức năng thận; hạn chế dùng NSAID kéo dài.' },
  { groups: ['nsaid', 'ssri'], severity: 'moderate', warning: 'Tăng nguy cơ xuất huyết tiêu hoá.', advice: 'Cân nhắc thuốc bảo vệ dạ dày, báo bác sĩ nếu đi ngoài phân đen.' },
  { groups: ['nsaid', 'methotrexate'], severity: 'severe', warning: 'NSAID làm tăng độc tính của Methotrexate (suy tuỷ, độc thận).', advice: 'Tránh phối hợp nếu không có chỉ định chuyên khoa.' },
  { groups: ['metformin', 'contrast'], severity: 'severe', warning: 'Nguy cơ nhiễm toan acid lactic khi chụp có tiêm thuốc cản quang.', advice: 'Tạm ngừng Metformin trước và 48 giờ sau chụp cản quang theo hướng dẫn bác sĩ.' },
  { groups: ['acei_arb', 'k_sparing'], severity: 'severe', warning: 'Nguy cơ tăng kali máu có thể gây rối loạn nhịp tim nguy hiểm.', advice: 'Cần xét nghiệm kali máu định kỳ khi phối hợp.' },
  { groups: ['clopidogrel', 'ppi_cyp2c19'], severity: 'moderate', warning: 'Omeprazole/Esomeprazole làm giảm hiệu quả chống kết tập tiểu cầu của Clopidogrel.', advice: 'Có thể đổi sang Pantoprazole theo chỉ định của bác sĩ.' },
  { groups: ['statin_cyp3a4', 'macrolide'], severity: 'severe', warning: 'Tăng nồng độ statin, nguy cơ tiêu cơ vân (đau cơ, nước tiểu sẫm màu).', advice: 'Tạm ngưng statin trong thời gian dùng kháng sinh hoặc đổi kháng sinh khác.' },
  { groups: ['statin_cyp3a4', 'azole'], severity: 'severe', warning: 'Kháng nấm azol làm tăng nồng độ statin, nguy cơ tổn thương cơ.', advice: 'Hỏi bác sĩ để tạm ngưng statin trong đợt điều trị nấm.' },
  { groups: ['statin_cyp3a4', 'amiodarone'], severity: 'moderate', warning: 'Tăng nguy cơ bệnh lý cơ khi dùng cùng Amiodarone.', advice: 'Giới hạn liều Simvastatin, theo dõi triệu chứng đau cơ.' },
  { groups: ['fluoroquinolone', 'antacid_mineral'], severity: 'moderate', warning: 'Canxi/sắt/magie/thuốc kháng acid làm giảm hấp thu kháng sinh Quinolon.', advice: 'Uống kháng sinh trước 2 giờ hoặc sau 6 giờ so với các thuốc này.' },
  { groups: ['levothyroxine', 'antacid_mineral'], severity: 'moderate', warning: 'Giảm hấp thu Levothyroxine.', advice: 'Uống Levothyroxine lúc đói buổi sáng, cách các thuốc này ít nhất 4 giờ.' },
  { groups: ['ssri', 'tramadol'], severity: 'severe', warning: 'Nguy cơ hội chứng serotonin và co giật.', advice: 'Tránh phối hợp; báo bác sĩ ngay nếu kích động, sốt, run cơ.' },
  { groups: ['benzodiazepine', 'opioid'], severity: 'critical', warning: 'Ức chế hô hấp nguy hiểm, có thể gây tử vong.', advice: 'Không tự ý dùng chung. Chỉ dùng khi bác sĩ chỉ định và theo dõi sát.' },
  { groups: ['digoxin', 'amiodarone'], severity: 'severe', warning: 'Amiodarone làm tăng nồng độ Digoxin, nguy cơ ngộ độc.', advice: 'Cần giảm liều Digoxin và theo dõi nồng độ thuốc trong máu.' },
  { groups: ['digoxin', 'macrolide'], severity: 'moderate', warning: 'Tăng nồng độ Digoxin trong máu.', advice: 'Theo dõi dấu hiệu buồn nôn, rối loạn nhịp tim.' },
  { groups: ['sildenafil', 'nitrate'], severity: 'critical', warning: 'Tụt huyết áp nghiêm trọng, có thể gây ngất hoặc nhồi máu cơ tim.', advice: 'Chống chỉ định phối hợp tuyệt đối.' },
  { groups: ['warfarin', 'macrolide'], severity: 'severe', warning: 'Tăng tác dụng chống đông, nguy cơ chảy máu.', advice: 'Theo dõi INR thường xuyên trong đợt kháng sinh.' },
  { groups: ['warfarin', 'fluoroquinolone'], severity: 'severe', warning: 'Quinolon làm tăng tác dụng của Warfarin, nguy cơ chảy máu.', advice: 'Theo dõi INR thường xuyên.' },
  { groups: ['warfarin', 'azole'], severity: 'severe', warning: 'Kháng nấm azol làm tăng mạnh tác dụng chống đông.', advice: 'Cần điều chỉnh liều Warfarin theo INR.' },
  { groups: ['warfarin', 'paracetamol'], severity: 'moderate', warning: 'Dùng Paracetamol liều cao kéo dài có thể làm tăng INR.', advice: 'Dùng liều thấp nhất có hiệu quả, theo dõi INR nếu dùng nhiều ngày.' },
  { groups: ['allopurinol', 'methotrexate'], severity: 'moderate', warning: 'Tăng độc tính trên tuỷ xương.', advice: 'Theo dõi công thức máu.' },
  { groups: ['sulfonylurea', 'fluoroquinolone'], severity: 'moderate', warning: 'Rối loạn đường huyết (hạ hoặc tăng đường huyết).', advice: 'Đo đường huyết thường xuyên trong đợt dùng kháng sinh.' },
  { groups: ['insulin', 'beta_blocker'], severity: 'moderate', warning: 'Chẹn beta có thể che lấp dấu hiệu hạ đường huyết (run tay, tim nhanh).', advice: 'Đo đường huyết đều đặn, chú ý vã mồ hôi, chóng mặt.' },
  { groups: ['sulfonylurea', 'beta_blocker'], severity: 'moderate', warning: 'Chẹn beta có thể che lấp dấu hiệu hạ đường huyết.', advice: 'Theo dõi đường huyết thường xuyên.' },
];

const SEVERITY_RANK = { none: 0, moderate: 1, severe: 2, critical: 3 } as const;

const stripVietnamese = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');

const findGroupsForDrug = (drugName: string): string[] => {
  const n = stripVietnamese(drugName);
  return Object.entries(DRUG_GROUPS)
    .filter(([, g]) => g.aliases.some((a) => n.includes(stripVietnamese(a))))
    .map(([key]) => key);
};

const summarizeInteractions = (interactions: DrugInteractionPair[]): DrugInteractionResult => {
  if (interactions.length === 0) {
    return {
      hasInteraction: false,
      severity: 'none',
      conflictingDrugs: [],
      warningMessage: 'Chưa phát hiện tương tác nguy hiểm giữa các thuốc đã chọn.',
      clinicalAdvice: 'Uống thuốc đúng liều và giờ giấc. Báo ngay bác sĩ nếu có dấu hiệu bất thường.',
      interactions: [],
    };
  }
  const sorted = [...interactions].sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);
  const top = sorted[0];
  const conflicting = Array.from(new Set(sorted.flatMap((i) => i.drugs)));
  return {
    hasInteraction: true,
    severity: top.severity,
    conflictingDrugs: conflicting,
    warningMessage:
      sorted.length > 1
        ? `Phát hiện ${sorted.length} cặp tương tác. Nghiêm trọng nhất: ${top.drugs.join(' + ')} — ${top.warning}`
        : `${top.drugs.join(' + ')}: ${top.warning}`,
    clinicalAdvice: top.advice,
    interactions: sorted,
  };
};

/** Kiểm tra cục bộ theo cơ sở dữ liệu tương tác & trùng hoạt chất (nhanh, không cần AI). */
export const checkDrugInteractionsLocal = (medicationNames: string[]): DrugInteractionPair[] => {
  const meds = Array.from(new Set(medicationNames.map((m) => String(m || '').trim()).filter(Boolean)));
  const medGroups = meds.map((name) => ({ name, groups: findGroupsForDrug(name) }));
  const found: DrugInteractionPair[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < medGroups.length; i++) {
    for (let j = i + 1; j < medGroups.length; j++) {
      const a = medGroups[i];
      const b = medGroups[j];
      if (stripVietnamese(a.name) === stripVietnamese(b.name)) continue;

      // Trùng hoạt chất (VD: Panadol + Efferalgan đều là Paracetamol)
      const dupGroup = a.groups.find((g) => b.groups.includes(g));
      if (dupGroup) {
        const key = `dup:${dupGroup}:${a.name}:${b.name}`;
        if (!seen.has(key)) {
          seen.add(key);
          found.push({
            drugs: [a.name, b.name],
            severity: dupGroup === 'paracetamol' || dupGroup === 'nsaid' || dupGroup === 'warfarin' ? 'severe' : 'moderate',
            warning: `Trùng nhóm hoạt chất ${DRUG_GROUPS[dupGroup].label} — nguy cơ quá liều.`,
            advice:
              dupGroup === 'paracetamol'
                ? 'Không dùng đồng thời nhiều thuốc chứa Paracetamol. Tổng liều tối đa 4g/ngày (người lớn).'
                : 'Hỏi bác sĩ/dược sĩ trước khi dùng chung hai thuốc cùng nhóm.',
            source: 'duplicate',
          });
        }
      }

      for (const rule of INTERACTION_RULES) {
        const [g1, g2] = rule.groups;
        const match = (a.groups.includes(g1) && b.groups.includes(g2)) || (a.groups.includes(g2) && b.groups.includes(g1));
        if (!match) continue;
        const key = `rule:${g1}:${g2}:${a.name}:${b.name}`;
        if (seen.has(key)) continue;
        seen.add(key);
        found.push({ drugs: [a.name, b.name], severity: rule.severity, warning: rule.warning, advice: rule.advice, source: 'rule' });
      }
    }
  }
  return found;
};

export const checkDrugInteractions = async (medicationNames: string[]): Promise<DrugInteractionResult> => {
  const meds = Array.from(new Set((medicationNames || []).map((m) => String(m || '').trim()).filter(Boolean)));
  if (meds.length < 2) {
    return {
      hasInteraction: false,
      severity: 'none',
      conflictingDrugs: [],
      warningMessage: 'Cần ít nhất 2 loại thuốc để kiểm tra tương tác.',
      clinicalAdvice: 'Tiếp tục dùng thuốc đúng theo hướng dẫn của bác sĩ.',
      interactions: [],
    };
  }

  const localFound = checkDrugInteractionsLocal(meds);

  // Bổ sung bằng AI để phát hiện các cặp ngoài cơ sở dữ liệu cục bộ
  let aiFound: DrugInteractionPair[] = [];
  if (getAiClient()) {
    try {
      const prompt = `Bạn là dược sĩ lâm sàng. Kiểm tra tương tác thuốc có ý nghĩa lâm sàng giữa TỪNG CẶP trong danh sách: ${meds
        .map((m) => `"${m}"`)
        .join(', ')}.
Chỉ liệt kê tương tác có bằng chứng rõ ràng (không bịa). Tên thuốc trong "drugs" phải giữ nguyên như danh sách đầu vào.
Trả về JSON: {"interactions":[{"drugs":["A","B"],"severity":"moderate"|"severe"|"critical","warning":"mô tả nguy cơ ngắn gọn tiếng Việt","advice":"lời khuyên ngắn gọn"}]}
Nếu không có tương tác, trả {"interactions":[]}.`;
      const response = await Promise.race([
        callGemini(prompt, { temperature: 0, responseMimeType: 'application/json' }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 15000)),
      ]);
      const parsed = extractJson<{ interactions?: any[] }>(response.text || '');
      // AI có thể "bịa" tương tác: chỉ nhận cặp mức nghiêm trọng trở lên và cả hai tên thuốc phải có trong danh sách đầu vào
      const inputByKey = new Map(meds.map((m) => [stripVietnamese(m), m]));
      const resolveName = (name: unknown): string | null => {
        const key = stripVietnamese(String(name || '').trim());
        if (!key) return null;
        if (inputByKey.has(key)) return inputByKey.get(key)!;
        const hit = meds.find((m) => {
          const mk = stripVietnamese(m);
          return mk.includes(key) || key.includes(mk);
        });
        return hit || null;
      };
      aiFound = (parsed?.interactions || [])
        .filter((it: any) => Array.isArray(it?.drugs) && it.drugs.length >= 2 && ['severe', 'critical'].includes(it.severity))
        .map((it: any) => ({ ...it, drugs: it.drugs.slice(0, 2).map(resolveName) }))
        .filter((it: any) => it.drugs[0] && it.drugs[1] && it.drugs[0] !== it.drugs[1])
        .map((it: any) => ({
          drugs: it.drugs as string[],
          severity: it.severity,
          warning: String(it.warning || 'Có nguy cơ tương tác thuốc.'),
          advice: String(it.advice || 'Hỏi ý kiến bác sĩ hoặc dược sĩ trước khi dùng chung.'),
          source: 'ai' as const,
        }));
    } catch (e) {
      console.warn('Lỗi AI Drug Interaction:', (e as Error).message);
    }
  }

  // Gộp, bỏ trùng cặp thuốc (ưu tiên kết quả cục bộ)
  const pairKey = (d: string[]) => d.map(stripVietnamese).sort().join('|');
  const localKeys = new Set(localFound.map((i) => pairKey(i.drugs)));
  const merged = [...localFound, ...aiFound.filter((i) => !localKeys.has(pairKey(i.drugs)))];

  return summarizeInteractions(merged);
};

// ==============================================================================
// TÍNH NĂNG: QUÉT ĐƠN THUỐC BẰNG AI (VISION OCR + TỰ ĐỘNG BÓC TÁCH LIỀU DÙNG)
// ==============================================================================
/**
 * Một dòng thuốc trích xuất từ ảnh đơn (cùng tên trường với model Medication):
 *  - name:              tên thuốc (kèm hàm lượng)
 *  - totalQuantity:     tổng số lượng kê trong đơn (VD "14 viên", "1 chai 100ml")
 *  - usageInstructions: cách dùng ghi trong đơn (VD "Uống sáng 1 viên, tối 1 viên sau ăn")
 * AI vẫn trả JSON với khoá quantity / usage, được đổi tên khi chuẩn hoá.
 */
export interface ExtractedPrescriptionMedication {
  name: string;
  totalQuantity: string;
  usageInstructions: string;
}

export interface PrescriptionScanResult {
  medications: ExtractedPrescriptionMedication[];
  interactionWarning?: DrugInteractionResult;
  isSample?: boolean;
}

const cleanText = (v: any, max: number): string =>
  String(v ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

const NULLISH_TEXT = /^(null|undefined|none|n\/a|không rõ|không có|-)$/i;

/** Chỉ giữ lại đúng 3 trường name / quantity / usage, bỏ mọi trường khác AI có thể trả thêm. */
export const normalizeScannedMedication = (m: any): ExtractedPrescriptionMedication | null => {
  const name = cleanText(m?.name, 150);
  if (!name || name.length < 2 || NULLISH_TEXT.test(name)) return null;
  const quantity = cleanText(m?.quantity, 100);
  const usage = cleanText(m?.usage, 500);
  return {
    name,
    totalQuantity: NULLISH_TEXT.test(quantity) ? '' : quantity,
    usageInstructions: NULLISH_TEXT.test(usage) ? '' : usage,
  };
};

const SAMPLE_PRESCRIPTION: PrescriptionScanResult = {
  medications: [
    {
      name: 'Augmentin 1g (Amoxicillin + Clavulanic acid)',
      totalQuantity: '14 viên',
      usageInstructions: 'Uống sáng 1 viên, tối 1 viên sau ăn',
    },
    {
      name: 'Paracetamol 500mg',
      totalQuantity: '10 viên',
      usageInstructions: 'Uống 1 viên khi sốt trên 38.5°C, cách nhau ít nhất 4-6 giờ',
    },
  ],
};

export const scanPrescriptionImage = async ({
  imageBase64,
  imageUrl,
}: OCRScanParams): Promise<PrescriptionScanResult> => {
  // Chỉ trả dữ liệu mẫu khi client chủ động yêu cầu demo (không gửi ảnh)
  if (!imageBase64 || imageBase64 === 'simulated_ocr_base64_data') {
    if (imageUrl) {
      throw new VisionError('Vui lòng gửi ảnh dạng base64 để AI nhận diện đơn thuốc.', 'IMAGE_REQUIRED', 400);
    }
    return { ...SAMPLE_PRESCRIPTION, isSample: true };
  }

  const prompt = `
Bạn là dược sĩ người Việt, chuyên đọc đơn thuốc (chữ in và chữ viết tay của bác sĩ Việt Nam).
Đọc KỸ phần kê thuốc trong ảnh và với MỖI thuốc chỉ trích xuất đúng 3 trường sau, giữ nguyên nội dung như ghi trong đơn. TUYỆT ĐỐI không bịa thuốc hay thông tin không có trong ảnh.

1. "name": tên thuốc kèm hàm lượng/dạng bào chế như trong đơn (VD "Amlodipin 5mg", "Augmentin 1g", "Siro Atussin 60ml"). Được sửa lỗi chính tả rõ ràng của tên biệt dược phổ biến.
2. "quantity": TỔNG số lượng thuốc được kê kèm đơn vị (VD "14 viên", "2 vỉ", "1 chai", "30 gói"). Thường nằm ở cột "SL" / "Số lượng" hoặc cuối dòng thuốc. Không có thì để "".
3. "usage": cách dùng như bác sĩ ghi, luôn giữ lượng dùng mỗi lần/mỗi buổi (VD "sáng 1", "1 sáng 1 tối") (liều mỗi lần, số lần/buổi trong ngày, trước/sau ăn, đường dùng...). VD "Uống sáng 1 viên, chiều 1 viên sau ăn", "Ngày uống 3 lần, mỗi lần 5ml". Không có thì để "".

Bỏ qua mọi thông tin khác (tên bệnh nhân, bác sĩ, cơ sở khám, chẩn đoán, ngày, chữ ký, lời dặn chung, tổng tiền...).
Nếu ảnh KHÔNG phải đơn thuốc hoặc không đọc được thuốc nào, trả {"medications": []}.

Chỉ trả về JSON đúng cấu trúc:
{"medications":[{"name":"string","quantity":"string","usage":"string"}]}`;

  const raw: any = await runVisionJson(prompt, imageBase64);

  const seen = new Set<string>();
  const medications: ExtractedPrescriptionMedication[] = (Array.isArray(raw?.medications) ? raw.medications : [])
    .map(normalizeScannedMedication)
    .filter((m: ExtractedPrescriptionMedication | null): m is ExtractedPrescriptionMedication => {
      if (!m) return false;
      const key = m.name.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

  if (medications.length === 0) {
    throw new VisionError(
      'Không tìm thấy thuốc nào trong ảnh. Hãy chụp thẳng, rõ nét, đủ sáng toàn bộ phần kê thuốc của đơn.',
      'NO_MEDICATION_FOUND',
      422
    );
  }

  const result: PrescriptionScanResult = { medications };

  // Rà soát tương tác giữa các thuốc vừa quét (không phải dữ liệu trích xuất, chỉ là cảnh báo kèm theo)
  if (medications.length >= 2) {
    try {
      const interaction = await checkDrugInteractions(medications.map((m: ExtractedPrescriptionMedication) => m.name));
      if (interaction?.hasInteraction) result.interactionWarning = interaction;
    } catch (err) {
      console.warn('Lỗi rà soát tương tác thuốc sau quét đơn:', err);
    }
  }

  return result;
};

// ==============================================================================
// QUÉT HÓA ĐƠN / BIÊN LAI CHI PHÍ Y TẾ
// ==============================================================================
export const EXPENSE_CATEGORIES = [
  'Khám bệnh',
  'Mua thuốc',
  'Xét nghiệm',
  'Tiền viện phí',
  'Tiêm phòng',
  'Thiết bị y tế',
  'Bảo hiểm',
  'Khác',
] as const;

export interface ReceiptScanItem {
  name: string;
  amount: number;
}

export interface ReceiptScanResult {
  /** Tổng số tiền người bệnh phải trả (VNĐ, số nguyên) */
  totalAmount: number;
  category: (typeof EXPENSE_CATEGORIES)[number];
  /** YYYY-MM-DD, không có hoặc ngày ở tương lai thì bỏ trống */
  expenseDate?: string;
  medicalFacility?: string;
  items: ReceiptScanItem[];
}

/** "1.250.000 đ", "1,250,000", 1250000 → 1250000 */
const toVndInteger = (value: unknown): number => {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.round(value);
  const digits = String(value ?? '').replace(/[^\d]/g, '');
  return digits ? Number(digits) : 0;
};

const MAX_RECEIPT_AMOUNT = 10_000_000_000; // 10 tỷ: lớn hơn coi như đọc sai

export const scanExpenseReceiptImage = async ({ imageBase64 }: OCRScanParams): Promise<ReceiptScanResult> => {
  if (!imageBase64) {
    throw new VisionError('Vui lòng gửi ảnh hóa đơn dạng base64 để AI nhận diện.', 'IMAGE_REQUIRED', 400);
  }

  const prompt = `
Bạn là kế toán bệnh viện người Việt, chuyên đọc hóa đơn, biên lai thu tiền viện phí, hóa đơn nhà thuốc và phiếu thu xét nghiệm ở Việt Nam.
Đọc KỸ ảnh và trích xuất đúng các trường sau. TUYỆT ĐỐI không bịa số liệu không có trong ảnh.

1. "totalAmount": số tiền người bệnh THỰC TRẢ (dòng "Tổng cộng", "Thành tiền", "Người bệnh trả", "Tổng thanh toán"; nếu có phần BHYT chi trả thì lấy phần người bệnh trả). Trả về SỐ NGUYÊN VNĐ, không dấu chấm/phẩy (VD "1.250.000 đ" → 1250000). Không thấy thì 0.
2. "category": chọn ĐÚNG MỘT trong: ${EXPENSE_CATEGORIES.map((c) => `"${c}"`).join(', ')}.
   Hóa đơn nhà thuốc → "Mua thuốc"; phiếu xét nghiệm/chẩn đoán hình ảnh → "Xét nghiệm"; tiền khám/công khám → "Khám bệnh"; nằm viện/viện phí nội trú → "Tiền viện phí"; vắc-xin → "Tiêm phòng"; máy đo, dụng cụ y tế → "Thiết bị y tế"; phí bảo hiểm → "Bảo hiểm"; còn lại → "Khác".
3. "expenseDate": ngày trên hóa đơn dạng "YYYY-MM-DD" (ảnh ghi ngày/tháng/năm kiểu Việt Nam). Không thấy thì "".
4. "medicalFacility": tên bệnh viện, phòng khám hoặc nhà thuốc in trên hóa đơn. Không thấy thì "".
5. "items": tối đa 15 khoản chính, mỗi khoản {"name": tên dịch vụ/thuốc, "amount": thành tiền dạng số nguyên VNĐ}. Không có bảng chi tiết thì [].

Bỏ qua: họ tên, địa chỉ, số thẻ BHYT của người bệnh, mã số thuế, chữ ký, con dấu.
Nếu ảnh KHÔNG phải hóa đơn/biên lai chi phí, trả {"totalAmount":0,"category":"Khác","expenseDate":"","medicalFacility":"","items":[]}.

Chỉ trả về JSON đúng cấu trúc:
{"totalAmount":0,"category":"string","expenseDate":"string","medicalFacility":"string","items":[{"name":"string","amount":0}]}`;

  const raw: any = await runVisionJson(prompt, imageBase64);

  const items: ReceiptScanItem[] = (Array.isArray(raw?.items) ? raw.items : [])
    .map((it: any) => ({ name: String(it?.name ?? '').trim().slice(0, 120), amount: toVndInteger(it?.amount) }))
    .filter((it: ReceiptScanItem) => it.name && it.amount > 0 && it.amount < MAX_RECEIPT_AMOUNT)
    .slice(0, 15);

  let totalAmount = toVndInteger(raw?.totalAmount);
  if (!totalAmount && items.length) totalAmount = items.reduce((sum, it) => sum + it.amount, 0);
  if (!totalAmount || totalAmount <= 0 || totalAmount >= MAX_RECEIPT_AMOUNT) {
    throw new VisionError(
      'Không đọc được số tiền trên hóa đơn. Hãy chụp thẳng, rõ nét, đủ sáng phần tổng tiền.',
      'NO_AMOUNT_FOUND',
      422
    );
  }

  const category = (EXPENSE_CATEGORIES as readonly string[]).includes(raw?.category) ? raw.category : 'Khác';

  // Chỉ nhận ngày hợp lệ, không ở tương lai (so theo giờ Việt Nam)
  let expenseDate: string | undefined;
  const rawDate = String(raw?.expenseDate ?? '').trim();
  const m = rawDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) {
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    const valid = d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
    const todayVn = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
    if (valid && +m[1] >= 2000 && rawDate <= todayVn) expenseDate = rawDate;
  }

  const medicalFacility = String(raw?.medicalFacility ?? '').trim().slice(0, 150) || undefined;

  return { totalAmount, category, expenseDate, medicalFacility, items };
};

// ==============================================================================
// BIG UPDATE: SÀNG LỌC TRIỆU CHỨNG LÂM SÀNG THÔNG MINH (SMART SYMPTOM CHECKER)
// ==============================================================================
export interface SymptomTriageInput {
  bodyPart?: string;
  symptoms: string[];
  duration?: string;
  severity?: string;
  patientAge?: number;
  patientGender?: string;
  underlyingConditions?: string;
}

export interface SymptomTriageResult {
  riskLevel: 'emergency' | 'see_doctor' | 'self_care';
  urgencyTitle: string;
  primaryAssessment: string;
  suggestedSpecialty: string;
  actionSteps: string[];
  warningSigns: string[];
  homeCareAdvice: string;
}

export const conductSymptomTriage = async (input: SymptomTriageInput): Promise<SymptomTriageResult> => {
  const { symptoms, bodyPart, duration, severity, patientAge, patientGender, underlyingConditions } = input;
  const symptomText = symptoms.join(', ').toLowerCase();

  // 1. Phân loại Khẩn cấp (Emergency)
  const isEmergency =
    /đau ngực|tức ngực|khó thở|đột quỵ|méo miệng|yếu nửa người|bất tỉnh|co giật|nôn ra máu|huyết áp.*(180|190|200)/i.test(
      symptomText + ' ' + (severity || '')
    );

  if (isEmergency) {
    return {
      riskLevel: 'emergency',
      urgencyTitle: '🔴 CẢNH BÁO NGUY CẤP - CẦN CẤP CỨU NGAY',
      primaryAssessment: 'Các triệu chứng cho thấy dấu hiệu của biến cố tim mạch hoặc hô hấp cấp tính nguy hiểm.',
      suggestedSpecialty: 'Khoa Cấp cứu (A&E) / Can thiệp Tim mạch',
      actionSteps: [
        'Gọi ngay Tổng đài Cấp cứu 115 hoặc nhờ người nhà đưa đến bệnh viện gần nhất.',
        'Cho người bệnh ngồi hoặc nằm ở tư thế nửa nằm nửa ngồi (tư thế Fowler), nới lỏng cổ áo.',
        'Tuyệt đối không để người bệnh tự lái xe hoặc vận động mạnh.',
        'Chuẩn bị sẵn thông tin bệnh nền và các thuốc đang sử dụng.',
      ],
      warningSigns: ['Khó thở tăng dần', 'Đau lan ra cánh tay trái hoặc hàm', 'Vã mồ hôi lạnh', 'Mất ý thức'],
      homeCareAdvice: 'Không tự ý cho uống nước đường hoặc thuốc hạ áp mạnh khi chưa có ý kiến của nhân viên y tế.',
    };
  }

  // 2. Sử dụng AI nếu có
  if (getAiClient()) {
    try {
      const prompt = `
        Bạn là Hệ thống Sàng lọc Triệu chứng Y tế Lâm sàng (Clinical Symptom Triage).
        Bệnh nhân: ${patientAge || 40} tuổi, giới tính: ${patientGender || 'không rõ'}.
        Tiền sử bệnh: ${underlyingConditions || 'Không có'}.
        Vùng cơ thể: ${bodyPart || 'Toàn thân'}.
        Triệu chứng: ${symptoms.join(', ')}.
        Thời gian diễn tiến: ${duration || '1-2 ngày'}.
        Mức độ tự đánh giá: ${severity || 'Vừa phải'}.

        Hãy đánh giá lâm sàng và trả về JSON chuẩn xác:
        {
          "riskLevel": "see_doctor" | "self_care",
          "urgencyTitle": "Tiêu đề mức độ",
          "primaryAssessment": "Đánh giá khả năng nguyên nhân sơ bộ (2-3 câu)",
          "suggestedSpecialty": "Chuyên khoa phù hợp (ví dụ: Nội Tiêu Hóa, Tai Mũi Họng, v.v.)",
          "actionSteps": ["Bước xử lý 1", "Bước xử lý 2", "Bước xử lý 3"],
          "warningSigns": ["Dấu hiệu nguy hiểm cần đi viện ngay 1", "Dấu hiệu 2"],
          "homeCareAdvice": "Hướng dẫn chăm sóc hỗ trợ tại nhà (nghỉ ngơi, dinh dưỡng, v.v.)"
        }
      `;
      const response = await callGemini(prompt);
      const raw = response.text || '';
      const match = raw.match(/\{[\s\S]*\}/);
      if (match) {
        return JSON.parse(match[0]);
      }
    } catch (e) {
      console.warn('Lỗi AI Symptom Triage:', (e as Error).message);
    }
  }

  // Fallback chuẩn y khoa
  const isHighFever = /sốt cao|đau bụng dữ dội|tiêu chảy nhiều/i.test(symptomText);
  if (isHighFever) {
    return {
      riskLevel: 'see_doctor',
      urgencyTitle: '🟡 CẦN THĂM KHÁM BÁC SĨ CHUYÊN KHOA',
      primaryAssessment: 'Triệu chứng có thể liên quan đến phản ứng viêm cấp hoặc nhiễm khuẩn.',
      suggestedSpecialty: 'Chuyên khoa Nội tổng quát / Tiêu hóa',
      actionSteps: [
        'Đặt lịch khám tại cơ sở y tế gần nhất trong vòng 24 - 48 giờ.',
        'Uống đủ nước và dung dịch bù điện giải (Oresol) theo tỷ lệ pha chuẩn.',
        'Theo dõi nhiệt độ cơ thể mỗi 3 - 4 giờ một lần.',
      ],
      warningSigns: ['Sốt liên tục trên 39 độ không hạ sau dùng thuốc', 'Đau bụng quặn thắt tăng dần', 'Nôn liên tục'],
      homeCareAdvice: 'Ăn cháo loãng, đồ ăn dễ tiêu hóa, tránh dầu mỡ và thức uống có cồn.',
    };
  }

  return {
    riskLevel: 'self_care',
    urgencyTitle: '🟢 THEO DÕI VÀ TỰ CHĂM SÓC TẠI NHÀ',
    primaryAssessment: 'Các biểu hiện nhẹ, nhiều khả năng do mệt mỏi, cảm cúm thông thường hoặc thay đổi thời tiết.',
    suggestedSpecialty: 'Bác sĩ Gia đình / Theo dõi nội khoa',
    actionSteps: [
      'Nghỉ ngơi đầy đủ từ 7 - 8 tiếng mỗi ngày.',
      'Uống nhiều nước ấm (tối thiểu 2 lít/ngày), bổ sung Vitamin C qua nước cam, chanh.',
      'Nếu sau 3 - 5 ngày triệu chứng không thuyên giảm, hãy đặt lịch khám bệnh.',
    ],
    warningSigns: ['Xuất hiện thêm sốt cao', 'Khó nuốt, đau rát họng dữ dội', 'Cơ thể suy kiệt'],
    homeCareAdvice: 'Giữ ấm cơ thể, súc họng bằng nước muối sinh lý 0.9% ngày 2-3 lần.',
  };
};


// ==============================================================================
// TÍNH NĂNG: QUÉT VÀ GIẢI MÃ MÃ QR CODE / MÃ MỜI GIA ĐÌNH BẰNG AI VISION
// ==============================================================================
export const scanQRCodeImage = async ({
  imageBase64,
  imageUrl,
}: OCRScanParams): Promise<{ inviteCode: string | null; rawPayload: string | null }> => {
  // 1. Giải mã QR trực tiếp bằng jsQR (nhanh, chính xác tuyệt đối với ảnh PNG/JPEG)
  if (imageBase64) {
    try {
      const jsQR = require('jsqr');
      const { PNG } = require('pngjs');
      const jpeg = require('jpeg-js');
      const cleanBase64 = imageBase64.replace(/^data:image\/[^;]+;base64,/, '');
      const buf = Buffer.from(cleanBase64, 'base64');

      let width = 0;
      let height = 0;
      let rgba: Uint8ClampedArray | null = null;

      // Kiểm tra magic bytes PNG (89 50 4E 47) hoặc JPEG (FF D8)
      if (buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
        const png = PNG.sync.read(buf);
        width = png.width;
        height = png.height;
        rgba = new Uint8ClampedArray(png.data);
      } else if (buf.length > 2 && buf[0] === 0xff && buf[1] === 0xd8) {
        const rawImg = jpeg.decode(buf, { useTArray: true });
        width = rawImg.width;
        height = rawImg.height;
        rgba = new Uint8ClampedArray(rawImg.data);
      }

      if (rgba && width > 0 && height > 0) {
        const codeResult = jsQR(rgba, width, height, { inversionAttempts: 'attemptBoth' });
        if (codeResult?.data) {
          const raw = String(codeResult.data).trim();
          let extracted: string | null = null;
          if (raw.startsWith('{') && raw.endsWith('}')) {
            try {
              const obj = JSON.parse(raw);
              extracted = (obj.inviteCode || obj.code || '').toString().trim().toUpperCase() || null;
            } catch {}
          }
          if (!extracted) {
            const fh = raw.match(/FH[A-Z0-9]{4,8}/i);
            const gen = raw.match(/[A-Z0-9]{6,8}/i);
            extracted = (fh ? fh[0] : gen ? gen[0] : raw).toUpperCase();
          }
          if (extracted) {
            return { inviteCode: extracted, rawPayload: raw };
          }
        }
      }
    } catch (qrDecodeErr) {
      console.warn('jsQR decode fallback sang AI Vision:', (qrDecodeErr as Error).message);
    }
  }

  const promptInstruction = `
    Bạn là hệ thống nhận diện và giải mã mã QR Code & Barcode thông minh (AI Barcode & QR Reader).
    Nhiệm vụ: Phân tích kỹ bức ảnh được chụp từ camera hoặc tải lên. Bức ảnh chứa mã QR Code, mã vạch hoặc màn hình điện thoại hiển thị mã mời nhóm gia đình.

    1. Quét và giải mã nội dung của mã QR Code trong bức ảnh.
    2. Nếu mã QR chứa chuỗi JSON (ví dụ: {"inviteCode":"FH1234"} hoặc {"code":"..."}), hãy trích xuất mã mời đó.
    3. Nếu ảnh chụp hiển thị trực tiếp mã mời gia đình (thường gồm 6 - 8 ký tự chữ và số, ví dụ "FHA123", "ABC890", hoặc chuỗi chữ in hoa), hãy trích xuất mã đó.
    4. Trả về DUY NHẤT một đối tượng JSON có định dạng:
    {
      "inviteCode": "MÃ_MỜI_VIẾT_HOA_NẾU_TÌM_THẤY_HOẶC_NULL",
      "rawPayload": "TOÀN_BỘ_NỘI_DUNG_GIẢI_MÃ_ĐƯỢC"
    }

    Nếu trong ảnh hoàn toàn không có mã QR, mã vạch hoặc mã mời nào, trả về:
    {
      "inviteCode": null,
      "rawPayload": null
    }
  `;

  if (getAiClient() && (imageBase64 || imageUrl)) {
    try {
      const parts: any[] = [{ text: promptInstruction }];
      if (imageBase64) {
        let mimeType = 'image/jpeg';
        const matchMime = imageBase64.match(/^data:(image\/[a-zA-Z+]+);base64,/);
        if (matchMime) {
          mimeType = matchMime[1];
        }
        const cleanBase64 = imageBase64.replace(/^data:image\/[^;]+;base64,/, '');
        parts.push({
          inlineData: {
            mimeType,
            data: cleanBase64,
          },
        });
      }

      const response = await callGemini(parts);
      const rawText = response.text || '';
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        let code = parsed.inviteCode ? String(parsed.inviteCode).trim().toUpperCase() : null;
        if (!code && parsed.rawPayload) {
          const m = String(parsed.rawPayload).match(/[A-Z0-9]{6,8}/i);
          if (m) code = m[0].toUpperCase();
        }
        return {
          inviteCode: code,
          rawPayload: parsed.rawPayload || rawText,
        };
      }
    } catch (err) {
      console.warn('Lỗi gọi Gemini QR scanner:', err);
    }
  }

  return { inviteCode: null, rawPayload: null };
};
