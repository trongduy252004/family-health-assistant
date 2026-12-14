import { pool } from '../config/db';
import { DbRow } from './base';
import { User } from './User';

export type ChatRole = 'user' | 'assistant';

const MAX_CONTENT = 2000;
const MAX_MESSAGES_PER_USER = 300;

/** Một tin nhắn trong cuộc trò chuyện giữa người dùng và trợ lý AI (bảng ai_conversations). */
export class AIConversation {
  protected id: string; // id UUID (khoá chính, tự sinh)
  protected user: User | null; // user_id → users.id
  protected role: ChatRole;
  protected content: string;
  protected intent: string | null;
  protected createdAt: Date;

  constructor();
  constructor(user: User | null, role: ChatRole, content: string, intent: string | null, createdAt: Date);
  constructor(user: User | null = null, role: ChatRole = 'user', content = '', intent: string | null = null, createdAt: Date = new Date()) {
    this.id = '';
    this.user = user;
    this.role = role;
    this.content = content;
    this.intent = intent;
    this.createdAt = createdAt;
  }

  /** Ánh xạ một dòng của bảng ai_conversations thành đối tượng. */
  static fromRow(row: DbRow): AIConversation {
    const message = new AIConversation(row.user_id ? User.fromRow({ id: row.user_id }) : null, row.role, row.content, row.intent ?? null, row.created_at);
    message.id = row.id;
    return message;
  }

  getId(): string {
    return this.id;
  }

  getUser(): User | null {
    return this.user;
  }

  toJSON() {
    return {
      id: this.id,
      userId: this.user?.getId(),
      role: this.role,
      content: this.content,
      intent: this.intent,
      createdAt: this.createdAt,
    };
  }

  getRole(): ChatRole {
    return this.role;
  }

  getContent(): string {
    return this.content;
  }

  getCreatedAt(): Date {
    return this.createdAt;
  }

  setContent(content: string): void {
    this.content = content;
  }

  /**
   * Lưu một lượt hỏi - đáp (câu trả lời ghi muộn hơn 1 ms để thứ tự luôn đúng).
   * question = null khi chỉ lưu câu trả lời. Mỗi người giữ tối đa 300 tin gần nhất.
   */
  static async saveTurn(userId: string, question: string | null, answer: string, intent: string): Promise<void> {
    if (question !== null) {
      await pool.query(
        `INSERT INTO ai_conversations (user_id, role, content, intent, created_at)
         VALUES ($1, 'user', $2, $3, clock_timestamp()), ($1, 'assistant', $4, $3, clock_timestamp() + INTERVAL '1 millisecond')`,
        [userId, question.slice(0, MAX_CONTENT), intent, answer.slice(0, MAX_CONTENT)]
      );
    } else {
      await pool.query(
        `INSERT INTO ai_conversations (user_id, role, content, intent, created_at) VALUES ($1, 'assistant', $2, $3, clock_timestamp())`,
        [userId, answer.slice(0, MAX_CONTENT), intent]
      );
    }
    await pool.query(
      `DELETE FROM ai_conversations WHERE user_id = $1 AND id NOT IN (
         SELECT id FROM ai_conversations WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2)`,
      [userId, MAX_MESSAGES_PER_USER]
    );
  }

  /** Vài tin gần nhất (cũ trước, mới sau) để AI hiểu câu hỏi nối tiếp. */
  static async findRecent(userId: string, count = 6): Promise<AIConversation[]> {
    const result = await pool.query('SELECT * FROM ai_conversations WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2', [userId, count]);
    return result.rows.reverse().map((row) => AIConversation.fromRow(row));
  }

  /** Một trang lịch sử chat (cũ trước, mới sau), lấy các tin trước mốc `before` hoặc theo offset. */
  static async findPage(userId: string, limit: number, offset: number, before: Date | null): Promise<{ messages: AIConversation[]; hasMore: boolean }> {
    const result = await pool.query(
      `WITH page AS (
         SELECT * FROM ai_conversations
         WHERE user_id = $1 AND ($4::timestamptz IS NULL OR created_at < $4::timestamptz)
         ORDER BY created_at DESC LIMIT $2 OFFSET $3
       )
       SELECT * FROM page ORDER BY created_at ASC, (role = 'user') DESC`,
      [userId, limit + 1, before ? 0 : offset, before]
    );
    const hasMore = result.rows.length > limit;
    const rows = hasMore ? result.rows.slice(-limit) : result.rows;
    return { messages: rows.map((row) => AIConversation.fromRow(row)), hasMore };
  }
}
