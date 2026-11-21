import fs from 'fs';
import path from 'path';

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

interface EmbeddingResponse {
  embedding: number[];
  dimension: number;
  model: string;
}

const EMBEDDING_SERVICE_URL = (
  process.env.EMBEDDING_SERVICE_URL || 'http://localhost:8001'
).replace(/\/$/, '');
const FAQ_SIMILARITY_THRESHOLD = Number(process.env.FAQ_SIMILARITY_THRESHOLD || '0.55');
const EMBEDDING_TIMEOUT_MS = Number(process.env.EMBEDDING_TIMEOUT_MS || '10000');

const faqEmbeddingCache = new Map<string, number[]>();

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

export const getTextEmbedding = async (text: string): Promise<number[]> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), EMBEDDING_TIMEOUT_MS);

  try {
    const response = await fetch(`${EMBEDDING_SERVICE_URL}/embedding`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Embedding service returned HTTP ${response.status}`);
    }
    const data = await response.json() as EmbeddingResponse;
    if (!Array.isArray(data.embedding) || data.embedding.length === 0) {
      throw new Error('Embedding service returned an empty vector');
    }
    return data.embedding;
  } finally {
    clearTimeout(timeout);
  }
};

export const findSimilarFaq = async (
  question: string,
  threshold = FAQ_SIMILARITY_THRESHOLD,
  limit = 3,
): Promise<FaqMatch[]> => {
  const queryEmbedding = await getTextEmbedding(question);
  const matches: FaqMatch[] = [];

  for (const faq of loadFaq()) {
    let faqEmbedding = faqEmbeddingCache.get(faq.question);
    if (!faqEmbedding) {
      faqEmbedding = await getTextEmbedding(faq.question);
      faqEmbeddingCache.set(faq.question, faqEmbedding);
    }

    const score = cosineSimilarity(queryEmbedding, faqEmbedding);
    if (score >= threshold) {
      matches.push({ faq, score });
    }
  }

  return matches
    .sort((left, right) => right.score - left.score)
    .slice(0, limit);
};
