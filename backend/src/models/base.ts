import { Pool, PoolClient } from 'pg';
import { pool } from '../config/db';

/** Một dòng dữ liệu PostgreSQL trả về (tên cột dạng snake_case). */
export type DbRow = Record<string, any>;

/** Kết nối dùng chung (pool) hoặc kết nối riêng trong một giao dịch (transaction). */
export type Db = Pool | PoolClient;

/** Ngày dạng chuỗi ISO "YYYY-MM-DD". */
export type DateString = string;

export const toNumber = (value: unknown): number | null =>
  value === null || value === undefined || value === '' ? null : Number(value);

export const toText = (value: unknown, max?: number): string | null => {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  if (!text) return null;
  return max ? text.slice(0, max) : text;
};

export const toDateString = (value: unknown): DateString | null => {
  if (!value) return null;
  const text = value instanceof Date ? value.toISOString() : String(value);
  const day = text.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
};

export const todayString = (): DateString => new Date().toISOString().slice(0, 10);

/** Chạy các câu lệnh trong một giao dịch: lỗi ở bất kỳ bước nào thì huỷ toàn bộ. */
export const withTransaction = async <T>(work: (client: PoolClient) => Promise<T>): Promise<T> => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const value = await work(client);
    await client.query('COMMIT');
    return value;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};
