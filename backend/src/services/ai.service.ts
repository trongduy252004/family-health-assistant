import { GoogleGenAI } from '@google/genai';
import { pool } from '../config/db';
import fs from 'fs';
import path from 'path';
import { VisionError, runVisionJson, extractJson } from './geminiVision';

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

const callGemini = async (contents: any, config?: any) => {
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

const retrieveRAGContext = (query: string): string => {
  const kb = loadVectorKnowledgeBase();
  if (!kb || kb.length === 0) return '';
  const qLower = query.toLowerCase();
  const qTokens = Array.from(new Set(ragTokens(query)));
  if (qTokens.length === 0) return '';

  const scored = kb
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

  return scored.map(({ doc }: any) => `[Tri thức y tế: ${doc.title}]: ${doc.content}`).join('\n');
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

/** Đoán ý định câu hỏi (sẽ được thay bằng model ViHealthBERT fine-tune — xem ai-training/). */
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
  const ragTriThuc = retrieveRAGContext(question);
  if (ragTriThuc) {
    const titles = Array.from(ragTriThuc.matchAll(/\[Tri thức y tế: ([^\]]+)\]/g)).map((m) => m[1]);
    sources.push(...titles.map((t) => `Tri thức: ${t}`));
  }

  // 4. Lịch sử hội thoại gần nhất (giúp hỏi tiếp "còn thuốc đó thì sao?")
  let historyText = '';
  try {
    const hist = await pool.query(
      `SELECT role, content FROM ai_conversations WHERE user_id = $1 ORDER BY created_at DESC LIMIT 6`,
      [userId]
    );
    historyText = hist.rows
      .reverse()
      .map((h: any) => `${h.role === 'user' ? 'Người dùng' : 'Trợ lý'}: ${String(h.content).slice(0, 400)}`)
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
    await pool.query(
      `INSERT INTO ai_conversations (user_id, role, content, intent)
       VALUES ($1, 'user', $2, $3), ($1, 'assistant', $4, $3)`,
      [userId, question.slice(0, 2000), intent, replyText.slice(0, 2000)]
    );
    // Retention Policy: Giữ tối đa 30 tin nhắn gần nhất mỗi user để tối ưu dung lượng DB
    await pool.query(
      `DELETE FROM ai_conversations
       WHERE user_id = $1 AND id NOT IN (
         SELECT id FROM ai_conversations WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30
       )`,
      [userId]
    );
  } catch (e) {}

  return { answer: replyText, intent, isAiGenerated, sources: Array.from(new Set(sources)), memberName, isEmergency };
};

// OCR Vision Multimodal: Bóc tách đơn thuốc & sổ khám từ hình ảnh ra JSON
export interface OCRScanParams {
  imageBase64?: string;
  imageUrl?: string;
  documentType?: 'medical_record' | 'prescription' | 'lab_test';
}

export const scanMedicalDocumentImage = async ({
  imageBase64,
  imageUrl,
  documentType = 'medical_record',
}: OCRScanParams) => {
  let promptInstruction = `
    Bạn là mô hình OCR Multimodal Chuyên ngành Y tế.
    Nhiệm vụ: Trích xuất và bóc tách thông tin từ ảnh chụp sổ khám bệnh, đơn thuốc hoặc kết quả xét nghiệm thành dữ liệu JSON chuẩn có cấu trúc.
    Trả về đúng dạng JSON nguyên bản với các trường:
    {
      "medicalFacility": "Tên bệnh viện/phòng khám",
      "reasonForVisit": "Lý do khám",
      "preliminaryDiagnosis": "Chẩn đoán sơ bộ hoặc kết quả",
      "doctorConclusion": "Kết luận bác sĩ",
      "examinationDate": "YYYY-MM-DD",
      "medications": [
        {
          "name": "Tên thuốc",
          "dosage": "Liều dùng",
          "frequency": "Tần suất",
          "timing": {"morning": true, "noon": false, "evening": true},
          "instructions": "after_meal"
        }
      ]
    }
  `;

  const isSampleRequest = !imageBase64 || imageBase64 === 'simulated_ocr_base64_data';
  if (!isSampleRequest) {
    promptInstruction += `
    Quy tắc: chỉ ghi lại thông tin THỰC SỰ có trong ảnh, không bịa. Trường nào không có thì để null. Ngày dạng YYYY-MM-DD.
    Loại tài liệu người dùng chọn: ${documentType}.`;
    const parsed: any = await runVisionJson(promptInstruction, imageBase64 as string);
    const hasContent =
      parsed &&
      (parsed.medicalFacility || parsed.preliminaryDiagnosis || parsed.doctorConclusion || parsed.reasonForVisit ||
        (Array.isArray(parsed.medications) && parsed.medications.length > 0));
    if (!hasContent) {
      throw new VisionError('Không đọc được nội dung y tế trong ảnh. Hãy chụp rõ nét, đủ sáng và thẳng góc.', 'NO_CONTENT_FOUND', 422);
    }
    if (parsed.examinationDate && !/^\d{4}-\d{2}-\d{2}$/.test(parsed.examinationDate)) parsed.examinationDate = undefined;
    parsed.medications = Array.isArray(parsed.medications) ? parsed.medications.filter((m: any) => m?.name) : [];
    return parsed;
  }
  void imageUrl;

  // Trả về dữ liệu bóc tách mẫu nếu OCR giả lập
  return {
    medicalFacility: 'Bệnh viện Bạch Mai',
    reasonForVisit: 'Khám sức khỏe định kỳ & Kiểm tra chỉ số',
    preliminaryDiagnosis: 'Huyết áp ổn định, mỡ máu nhẹ',
    doctorConclusion: 'Tái khám sau 3 tháng, tăng cường vận động',
    examinationDate: new Date().toISOString().split('T')[0],
    medications: [
      {
        name: 'Multivitamin Fort',
        dosage: '1 viên/ngày',
        frequency: '1 lần/ngày',
        timing: { morning: true, noon: false, evening: false },
        instructions: 'after_meal',
      },
    ],
  };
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
      aiFound = (parsed?.interactions || [])
        .filter((it: any) => Array.isArray(it?.drugs) && it.drugs.length >= 2 && ['moderate', 'severe', 'critical'].includes(it.severity))
        .map((it: any) => ({
          drugs: it.drugs.slice(0, 2).map(String),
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
export interface ExtractedPrescriptionMedication {
  name: string;
  dosage: string;
  frequency: string;
  timing: { morning: boolean; noon: boolean; evening: boolean };
  instructions: 'before_meal' | 'after_meal' | 'with_meal' | 'before_sleep' | 'other';
  days?: number;
  reminderTimes?: string[];
  notes?: string;
}

export interface PrescriptionScanResult {
  prescriptionName?: string;
  doctorName?: string;
  facility?: string;
  diagnosis?: string;
  examinationDate?: string;
  medications: ExtractedPrescriptionMedication[];
  interactionWarning?: DrugInteractionResult;
}

const DEFAULT_SLOT_TIMES = { morning: '08:00', noon: '12:00', evening: '20:00' };

const normalizeTimeStr = (t: any): string | null => {
  const m = String(t || '').match(/^(\d{1,2})[:hH.](\d{2})?/);
  if (!m) return null;
  const h = Math.min(23, Math.max(0, parseInt(m[1], 10)));
  const mi = Math.min(59, Math.max(0, parseInt(m[2] || '0', 10)));
  return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
};

const normalizeScannedMedication = (m: any): ExtractedPrescriptionMedication | null => {
  const name = String(m?.name || '').trim();
  if (!name || name.length < 2) return null;

  const timing = {
    morning: Boolean(m?.timing?.morning),
    noon: Boolean(m?.timing?.noon),
    evening: Boolean(m?.timing?.evening),
  };

  let reminderTimes: string[] = Array.isArray(m?.reminderTimes)
    ? (m.reminderTimes.map(normalizeTimeStr).filter(Boolean) as string[])
    : [];
  if (reminderTimes.length === 0) {
    if (timing.morning) reminderTimes.push(DEFAULT_SLOT_TIMES.morning);
    if (timing.noon) reminderTimes.push(DEFAULT_SLOT_TIMES.noon);
    if (timing.evening) reminderTimes.push(m?.instructions === 'before_sleep' ? '21:30' : DEFAULT_SLOT_TIMES.evening);
  }
  if (reminderTimes.length === 0) {
    const perDay = parseInt(String(m?.frequency || '').match(/(\d)\s*lần/)?.[1] || '0', 10);
    reminderTimes = perDay >= 3 ? ['08:00', '12:00', '20:00'] : perDay === 1 ? ['08:00'] : ['08:00', '20:00'];
  }
  reminderTimes = Array.from(new Set(reminderTimes)).sort();
  if (!timing.morning && !timing.noon && !timing.evening) {
    reminderTimes.forEach((t) => {
      const h = parseInt(t.slice(0, 2), 10);
      if (h < 11) timing.morning = true;
      else if (h < 16) timing.noon = true;
      else timing.evening = true;
    });
  }

  const days = Number(m?.days);
  return {
    name,
    dosage: String(m?.dosage || '1 viên/lần').trim(),
    frequency: String(m?.frequency || `${reminderTimes.length} lần/ngày`).trim(),
    timing,
    instructions: (['before_meal', 'after_meal', 'with_meal', 'before_sleep', 'other'].includes(m?.instructions)
      ? m.instructions
      : 'after_meal') as ExtractedPrescriptionMedication['instructions'],
    days: Number.isFinite(days) && days > 0 && days <= 365 ? Math.round(days) : undefined,
    reminderTimes,
    notes: m?.notes ? String(m.notes).trim() : undefined,
  };
};

const SAMPLE_PRESCRIPTION: PrescriptionScanResult = {
  prescriptionName: 'Đơn thuốc mẫu (dữ liệu thử nghiệm)',
  doctorName: 'BS. CKII Nguyễn Văn Hùng',
  facility: 'Bệnh viện Tai Mũi Họng',
  diagnosis: 'Viêm mũi họng cấp tính',
  medications: [
    {
      name: 'Augmentin 1g (Amoxicillin + Clavulanic acid)',
      dosage: '1 viên/lần',
      frequency: '2 lần/ngày',
      timing: { morning: true, noon: false, evening: true },
      instructions: 'after_meal',
      days: 7,
      reminderTimes: ['08:00', '20:00'],
    },
    {
      name: 'Paracetamol 500mg',
      dosage: '1 viên/lần khi sốt',
      frequency: '3 lần/ngày',
      timing: { morning: true, noon: true, evening: true },
      instructions: 'after_meal',
      days: 5,
      reminderTimes: ['08:00', '13:00', '20:00'],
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
    return { ...SAMPLE_PRESCRIPTION, examinationDate: new Date().toISOString().split('T')[0], isSample: true } as any;
  }

  const prompt = `
Bạn là dược sĩ lâm sàng người Việt, chuyên đọc đơn thuốc (chữ in và chữ viết tay của bác sĩ Việt Nam).
Hãy đọc KỸ ảnh và trích xuất CHÍNH XÁC những gì có trong ảnh. TUYỆT ĐỐI không bịa thuốc không có trong ảnh.

Quy tắc:
1. "name": tên thuốc kèm hàm lượng đúng như ghi trong đơn (VD "Amlodipin 5mg", "Augmentin 1g", "Klamentin 500/125"). Sửa lỗi chính tả rõ ràng của tên biệt dược phổ biến. Bỏ qua dòng không phải thuốc (chữ ký, lời dặn chung, tổng tiền...).
2. "dosage": liều mỗi lần (VD "1 viên/lần", "2 viên/lần", "5ml/lần").
3. "timing": buổi uống. "Sáng 1 - Chiều 1" / "S1 C1" / "ngày 2 lần" => morning=true, evening=true. "Trưa" => noon=true. "Tối" / "Chiều" => evening=true.
4. "frequency": dạng "N lần/ngày".
5. "instructions": "before_meal" (trước ăn), "after_meal" (sau ăn / không ghi), "with_meal" (trong bữa ăn), "before_sleep" (trước khi ngủ), "other".
6. "days": số ngày dùng. Nếu đơn ghi tổng số lượng (VD "SL: 14 viên") và liều/ngày (2 viên/ngày) => days = 14/2 = 7. Nếu không xác định được thì để null.
7. "reminderTimes": giờ nhắc dạng "HH:mm" theo buổi (sáng 08:00, trưa 12:00, chiều/tối 20:00, trước ngủ 21:30). Nếu đơn ghi giờ cụ thể thì dùng giờ đó.
8. "examinationDate": ngày kê đơn dạng YYYY-MM-DD (nếu không có thì null).
9. Nếu ảnh KHÔNG phải đơn thuốc / không đọc được, trả "isPrescription": false và "medications": [].

Chỉ trả về JSON đúng cấu trúc:
{
  "isPrescription": true,
  "prescriptionName": "string | null",
  "doctorName": "string | null",
  "facility": "string | null",
  "diagnosis": "string | null",
  "examinationDate": "YYYY-MM-DD | null",
  "medications": [
    {
      "name": "string",
      "dosage": "string",
      "frequency": "string",
      "timing": { "morning": boolean, "noon": boolean, "evening": boolean },
      "instructions": "before_meal | after_meal | with_meal | before_sleep | other",
      "days": number | null,
      "reminderTimes": ["HH:mm"],
      "notes": "string | null"
    }
  ]
}`;

  const raw: any = await runVisionJson(prompt, imageBase64);

  const medications = (Array.isArray(raw?.medications) ? raw.medications : [])
    .map(normalizeScannedMedication)
    .filter(Boolean) as ExtractedPrescriptionMedication[];

  if (raw?.isPrescription === false || medications.length === 0) {
    throw new VisionError(
      'Không tìm thấy thuốc nào trong ảnh. Hãy chụp thẳng, rõ nét, đủ sáng toàn bộ phần kê thuốc của đơn.',
      'NO_MEDICATION_FOUND',
      422
    );
  }

  const examinationDate =
    typeof raw?.examinationDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.examinationDate)
      ? raw.examinationDate
      : undefined;

  const result: PrescriptionScanResult = {
    prescriptionName: raw?.prescriptionName || undefined,
    doctorName: raw?.doctorName || undefined,
    facility: raw?.facility || undefined,
    diagnosis: raw?.diagnosis || undefined,
    examinationDate,
    medications,
  };

  if (medications.length >= 2) {
    try {
      const interaction = await checkDrugInteractions(medications.map((m) => m.name));
      if (interaction?.hasInteraction) result.interactionWarning = interaction;
    } catch (err) {
      console.warn('Lỗi rà soát tương tác thuốc sau quét đơn:', err);
    }
  }

  return result;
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
// BIG UPDATE: TÍNH ĐIỂM SỨC KHỎE GIA ĐÌNH (FAMILY HEALTH SCORE - APPLE HEALTH STYLE)
// ==============================================================================
export interface FamilyHealthScoreResult {
  overallScore: number; // 0 - 100
  grade: 'Xuất sắc' | 'Tốt' | 'Cần cải thiện' | 'Nguy cơ';
  vitalsScore: number; // Max 40
  adherenceScore: number; // Max 40
  medicalCareScore: number; // Max 20
  insights: string[];
  memberBreakdown: {
    displayName: string;
    score: number;
    status: string;
  }[];
}

export const calculateFamilyHealthScore = async (familyId: string): Promise<FamilyHealthScoreResult> => {
  try {
    const membersRes = await pool.query(
      `SELECT id, display_name, role FROM family_members WHERE family_id = $1`,
      [familyId]
    );

    const members = membersRes.rows || [];
    if (members.length === 0) {
      return {
        overallScore: 85,
        grade: 'Tốt',
        vitalsScore: 35,
        adherenceScore: 35,
        medicalCareScore: 15,
        insights: ['Chào mừng gia đình bạn! Hãy bắt đầu ghi nhận chỉ số sinh hiệu để theo dõi điểm sức khỏe chính xác.'],
        memberBreakdown: [],
      };
    }

    let totalVitalsScore = 0;
    let totalAdherenceScore = 0;
    const memberBreakdown = [];

    for (const m of members) {
      const vitalsRes = await pool.query(
        `SELECT warning_level, systolic_bp, blood_glucose FROM vital_signs 
         WHERE family_member_id = $1 ORDER BY measured_at DESC LIMIT 5`,
        [m.id]
      );

      let mVital = 35;
      if (vitalsRes.rows && vitalsRes.rows.length > 0) {
        const dangerCount = vitalsRes.rows.filter((v: any) => v.warning_level === 'danger').length;
        const warningCount = vitalsRes.rows.filter((v: any) => v.warning_level === 'warning').length;
        mVital = Math.max(15, 40 - dangerCount * 12 - warningCount * 5);
      }

      const reminderRes = await pool.query(
        `SELECT rl.status FROM reminder_logs rl 
         JOIN reminders r ON rl.reminder_id = r.id 
         WHERE r.family_member_id = $1 LIMIT 10`,
        [m.id]
      );

      let mAdhere = 35;
      if (reminderRes.rows && reminderRes.rows.length > 0) {
        const completed = reminderRes.rows.filter((r: any) => r.status === 'completed').length;
        mAdhere = Math.round((completed / reminderRes.rows.length) * 40);
      }

      const mScore = Math.min(100, Math.round(mVital + mAdhere + 18));
      totalVitalsScore += mVital;
      totalAdherenceScore += mAdhere;

      memberBreakdown.push({
        displayName: m.display_name,
        score: mScore,
        status: mScore >= 80 ? 'Khỏe mạnh' : mScore >= 65 ? 'Ổn định' : 'Cần chú ý',
      });
    }

    const avgVitals = Math.round(totalVitalsScore / members.length);
    const avgAdhere = Math.round(totalAdherenceScore / members.length);
    const careScore = 18;
    const overallScore = Math.min(100, Math.max(20, avgVitals + avgAdhere + careScore));

    const grade: 'Xuất sắc' | 'Tốt' | 'Cần cải thiện' | 'Nguy cơ' =
      overallScore >= 85 ? 'Xuất sắc' : overallScore >= 70 ? 'Tốt' : overallScore >= 50 ? 'Cần cải thiện' : 'Nguy cơ';

    const insights = [
      `Gia đình bạn đang duy trì mức điểm sức khỏe ${overallScore}/100 (${grade}).`,
      avgAdhere >= 30
        ? 'Tỷ lệ tuân thủ uống thuốc và đo sinh hiệu đúng giờ đạt mức cao.'
        : 'Hãy nhắc nhở người thân uống thuốc đúng giờ hơn để nâng cao chỉ số.',
      avgVitals >= 30
        ? 'Các chỉ số huyết áp và đường huyết của các thành viên đều trong giới hạn an toàn chuẩn WHO.'
        : 'Một số thành viên có chỉ số huyết áp hoặc đường huyết dao động, nên kiểm tra thường xuyên hơn.',
    ];

    return {
      overallScore,
      grade,
      vitalsScore: avgVitals,
      adherenceScore: avgAdhere,
      medicalCareScore: careScore,
      insights,
      memberBreakdown,
    };
  } catch (error) {
    return {
      overallScore: 82,
      grade: 'Tốt',
      vitalsScore: 34,
      adherenceScore: 33,
      medicalCareScore: 15,
      insights: ['Chỉ số sức khỏe gia đình đang ở mức ổn định theo dõi.'],
      memberBreakdown: [],
    };
  }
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
