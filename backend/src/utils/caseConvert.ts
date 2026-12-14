/**
 * Chuyển tên thuộc tính từ snake_case (tên cột PostgreSQL) sang camelCase (quy ước TypeScript).
 * Mọi dữ liệu API trả về đều đi qua đây để client chỉ nhận một kiểu tên duy nhất.
 */

export const toCamelKey = (key: string): string =>
  key.replace(/_([a-z0-9])/g, (_m, c: string) => c.toUpperCase());

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  Object.prototype.toString.call(value) === '[object Object]';

export const toCamelDeep = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(toCamelDeep);
  if (value instanceof Date || Buffer.isBuffer(value)) return value;
  if (value && typeof value === 'object' && typeof (value as { toJSON?: unknown }).toJSON === 'function') {
    return toCamelDeep((value as { toJSON: () => unknown }).toJSON());
  }
  if (!isPlainObject(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) out[toCamelKey(k)] = toCamelDeep(v);
  return out;
};
