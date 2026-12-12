import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';

/**
 * Embedding cho RAG (tìm tri thức / FAQ gần nghĩa với câu hỏi).
 *
 * Dùng Gemini Embedding (gemini-embedding-001) qua GEMINI_API_KEY sẵn có, không cần thêm server.
 * Gemini lỗi → trả lỗi để ai.service quay về chấm điểm từ khoá.
 */

interface FaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
}

interface FaqMatch {
  faq: FaqItem;
  score: number;
}

export interface KnowledgeDoc {
  id?: string;
  category?: string;
  title: string;
  content: string;
}

const GEMINI_EMBED_MODEL = process.env.GEMINI_EMBED_MODEL || 'gemini-embedding-001';
const GEMINI_EMBED_DIM = Number(process.env.GEMINI_EMBED_DIM || '768');
const FAQ_SIMILARITY_THRESHOLD = Number(process.env.FAQ_SIMILARITY_THRESHOLD || '0.7');
const EMBEDDING_TIMEOUT_MS = Number(process.env.EMBEDDING_TIMEOUT_MS || '10000');

type Role = 'query' | 'document';

const docEmbeddingCache = new Map<string, number[]>();
let providerDownUntil = 0; // tạm ngưng gọi khi nhà cung cấp lỗi liên tục (tránh làm chậm mọi câu chat)

export const cosineSimilarity = (left: number[], right: number[]): number => {
  if (left.length !== right.length || left.length === 0) return 0;

  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;
  for (let i = 0; i < left.length; i += 1) {
    dot += left[i] * right[i];
    leftNorm += left[i] * left[i];
    rightNorm += right[i] * right[i];
  }
  if (leftNorm === 0 || rightNorm === 0) return 0;
  return dot / (Math.sqrt(leftNorm) * Math.sqrt(rightNorm));
};

export const loadFaq = (): FaqItem[] => {
  const faqPath = path.join(__dirname, '../data/faq.json');
  if (!fs.existsSync(faqPath)) return [];
  return JSON.parse(fs.readFileSync(faqPath, 'utf8')) as FaqItem[];
};

const withTimeout = <T>(p: Promise<T>, ms: number): Promise<T> =>
  Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('embedding timeout')), ms))]);

let geminiClient: GoogleGenAI | null = null;
const embedGemini = async (texts: string[], role: Role): Promise<number[][]> => {
  if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY chưa cấu hình');
  geminiClient = geminiClient || new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const res = await withTimeout(
    geminiClient.models.embedContent({
      model: GEMINI_EMBED_MODEL,
      contents: texts,
      config: { taskType: role === 'query' ? 'RETRIEVAL_QUERY' : 'RETRIEVAL_DOCUMENT', outputDimensionality: GEMINI_EMBED_DIM },
    }),
    EMBEDDING_TIMEOUT_MS
  );
  const vectors = (res.embeddings || []).map((e) => e.values || []);
  if (vectors.length !== texts.length || vectors.some((v) => v.length === 0)) throw new Error('Gemini trả embedding rỗng');
  return vectors;
};

/** Embedding nhiều đoạn văn cùng lúc (Gemini nhận theo lô) */
export const getTextEmbeddings = async (texts: string[], role: Role = 'query'): Promise<number[][]> => {
  if (Date.now() < providerDownUntil) throw new Error('embedding provider tạm ngưng sau lỗi gần đây');
  try {
    return await embedGemini(texts, role);
  } catch (e) {
    providerDownUntil = Date.now() + 60_000;
    throw e;
  }
};

export const getTextEmbedding = async (text: string, role: Role = 'query'): Promise<number[]> =>
  (await getTextEmbeddings([text], role))[0];

/** Embedding tài liệu có cache trong bộ nhớ (tính một lần cho mỗi nội dung) */
const getDocEmbeddings = async (texts: string[]): Promise<number[][]> => {
  const missing = texts.filter((t) => !docEmbeddingCache.has(t));
  for (let i = 0; i < missing.length; i += 50) {
    const batch = missing.slice(i, i + 50);
    const vecs = await getTextEmbeddings(batch, 'document');
    batch.forEach((t, j) => docEmbeddingCache.set(t, vecs[j]));
  }
  return texts.map((t) => docEmbeddingCache.get(t) as number[]);
};

/** Xếp hạng tài liệu tri thức theo độ gần nghĩa với câu hỏi */
export const rankKnowledgeDocs = async (
  question: string,
  docs: KnowledgeDoc[],
  limit = 3,
  threshold = 0.5
): Promise<{ doc: KnowledgeDoc; score: number }[]> => {
  if (!docs.length) return [];
  const [qv, dvs] = await Promise.all([
    getTextEmbedding(question, 'query'),
    getDocEmbeddings(docs.map((d) => `${d.title}. ${d.content}`)),
  ]);
  return docs
    .map((doc, i) => ({ doc, score: cosineSimilarity(qv, dvs[i]) }))
    .filter((x) => x.score >= threshold)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
};

export const findSimilarFaq = async (
  question: string,
  threshold = FAQ_SIMILARITY_THRESHOLD,
  limit = 3,
): Promise<FaqMatch[]> => {
  const faqs = loadFaq();
  if (!faqs.length) return [];
  const [queryEmbedding, faqEmbeddings] = await Promise.all([
    getTextEmbedding(question, 'query'),
    getDocEmbeddings(faqs.map((f) => f.question)),
  ]);
  return faqs
    .map((faq, i) => ({ faq, score: cosineSimilarity(queryEmbedding, faqEmbeddings[i]) }))
    .filter((m) => m.score >= threshold)
    .sort((left, right) => right.score - left.score)
    .slice(0, limit);
};
