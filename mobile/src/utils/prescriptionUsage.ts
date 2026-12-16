/**
 * Suy ra lịch nhắc uống thuốc từ 2 trường "cách dùng" + "tổng số lượng" của đơn thuốc.
 * AI chỉ trích xuất tên thuốc / tổng số lượng / cách dùng; giờ nhắc, số ngày dùng... được
 * tính tại đây (quy tắc cố định, không gọi AI) để người dùng kiểm tra và chỉnh trước khi lưu.
 */

export interface UsageSchedule {
  reminderTimes: string[];
  timing: { morning: boolean; noon: boolean; evening: boolean };
  instructions: 'before_meal' | 'after_meal' | 'with_meal';
  /** Số lần dùng mỗi ngày */
  timesPerDay: number;
  /** Số ngày dùng = tổng số lượng / lượng dùng mỗi ngày (nếu tính được) */
  days?: number;
  frequencyLabel: string;
}

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd');

const toNumber = (s: string): number => {
  const t = s.replace(',', '.').trim();
  if (/^\d+\s*\/\s*\d+$/.test(t)) {
    const [a, b] = t.split('/').map(Number);
    return b ? a / b : 0;
  }
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : 0;
};

/** Lấy số lượng ở đầu chuỗi tổng số lượng, VD "14 viên" → 14, "2 vỉ x 10 viên" → 20 */
export const parseTotalQuantity = (quantity?: string | null): number | undefined => {
  if (!quantity) return undefined;
  const q = normalize(quantity);
  const pack = q.match(/(\d+)\s*(?:vi|hop)\s*[x×*]\s*(\d+)/);
  if (pack) return Number(pack[1]) * Number(pack[2]);
  const m = q.match(/(\d+(?:[.,]\d+)?)/);
  const n = m ? toNumber(m[1]) : 0;
  return n > 0 ? n : undefined;
};

export const deriveScheduleFromUsage = (usage?: string | null, quantity?: string | null): UsageSchedule => {
  const u = normalize(usage || '');

  // Các buổi uống được nhắc tới, kèm lượng mỗi buổi nếu có ("sáng 1 viên", "S1 C1", "tối 1/2 viên")
  const slotDefs: { key: 'morning' | 'noon' | 'afternoon' | 'evening'; re: RegExp }[] = [
    { key: 'morning', re: /(?:\bsang\b|\bs(?=\s*\d))\s*:?\s*(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?)?/ },
    { key: 'noon', re: /(?:\btrua\b|\btr(?=\s*\d))\s*:?\s*(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?)?/ },
    { key: 'afternoon', re: /(?:\bchieu\b|\bc(?=\s*\d))\s*:?\s*(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?)?/ },
    { key: 'evening', re: /(?:\btoi\b|\bt(?=\s*\d)|truoc (?:khi )?ngu)\s*:?\s*(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?)?/ },
  ];
  const slots: { key: string; amount: number }[] = [];
  // Kiểu ghi lượng đứng trước buổi: "1 sáng 1 tối", "1 viên sáng", "uống 1/2 viên buổi tối"
  const NUM = '(\\d+(?:[.,]\\d+)?(?:\\s*\\/\\s*\\d+)?)';
  const amountFirst = new RegExp(`^\\s*(?:uong\\s*)?${NUM}\\s*(?:vien|goi|ong|ml|giot)?\\s*(?:vao\\s*)?(?:buoi\\s*)?(?:sang|trua|chieu|toi)\\b`).test(u);
  const slotWords: Record<string, string> = { morning: 'sang', noon: 'trua', afternoon: 'chieu', evening: 'toi' };
  for (const def of slotDefs) {
    if (amountFirst) {
      const m = u.match(new RegExp(`${NUM}\\s*(?:vien|goi|ong|ml|giot)?\\s*(?:vao\\s*)?(?:buoi\\s*)?${slotWords[def.key]}\\b`));
      if (m) {
        slots.push({ key: def.key, amount: toNumber(m[1]) });
        continue;
      }
    }
    const m = u.match(def.re);
    if (m) slots.push({ key: def.key, amount: m[1] ? toNumber(m[1]) : 0 });
  }

  // "ngày 2 lần", "2 lần/ngày", "x 3 lần"
  const perDayMatch = u.match(/(\d+)\s*lan\s*(?:\/|mot|moi|trong)?\s*ngay/) || u.match(/ngay\s*(?:uong|dung|xit|nho|boi)?\s*(\d+)\s*lan/);
  const perDayFromText = perDayMatch ? Number(perDayMatch[1]) : 0;
  // "mỗi lần 1 viên", "1 viên/lần", "lần 2 viên"
  const perDoseMatch =
    u.match(/moi lan\s*(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?)/) ||
    u.match(/(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?)\s*(?:vien|goi|ong|ml|giot|nhat|lan xit|nhat xit)?\s*\/\s*lan/) ||
    u.match(/\blan\s*(\d+(?:[.,]\d+)?)/) ||
    u.match(/(?:uong|dung|ngam|nhai)\s*(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?)\s*(?:vien|goi|ong)/);
  const perDose = perDoseMatch ? toNumber(perDoseMatch[1]) : 0;
  // "ngày 1 viên", "ngày uống 2 gói": tổng lượng dùng trong ngày (không nói số lần)
  const dailyAmountMatch = perDayFromText
    ? null
    : u.match(/ngay\s*(?:uong|dung)?\s*(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?)\s*(?:vien|goi|ong)\b/);
  const dailyAmount = dailyAmountMatch ? toNumber(dailyAmountMatch[1]) : 0;

  // Giờ ghi rõ trong cách dùng: "lúc 20h", "8h30", "20:00", "8 giờ tối"
  const clockTimes: string[] = [];
  const clockRe = /(\d{1,2})\s*(?:h(?![a-z])|gio\b)\s*(\d{1,2})?|(\d{1,2}):(\d{2})/g;
  let cm: RegExpExecArray | null;
  while ((cm = clockRe.exec(u)) !== null) {
    let hour = Number(cm[1] ?? cm[3]);
    const minute = Number(cm[2] ?? cm[4] ?? 0);
    const after = u.slice(clockRe.lastIndex, clockRe.lastIndex + 8);
    // Phần câu đứng trước con số, tính từ dấu phẩy/chấm gần nhất
    const clause = u.slice(0, cm.index).split(/[,.;]/).pop() || '';
    // "cách 8h", "mỗi 6 giờ", "cách nhau ít nhất 4 giờ", "trong 24h" là khoảng thời gian, không phải giờ uống;
    // riêng "lúc 20h", "vào 8 giờ" luôn là giờ uống
    const isClock = /(?:luc|vao)\s*$/.test(clause);
    if (!isClock && /\b(?:cach|moi|trong|sau|truoc|it nhat|toi thieu)\b/.test(clause)) continue;
    if (hour < 12 && /^\s*(?:toi|chieu)/.test(after)) hour += 12;
    if (hour <= 23 && minute <= 59) {
      clockTimes.push(`${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`);
    }
  }

  let timesPerDay = clockTimes.length || slots.length || perDayFromText || 0;
  if (!timesPerDay && dailyAmount > 0 && dailyAmount <= 1) timesPerDay = 1;
  if (!timesPerDay) timesPerDay = /khi (?:sot|dau|can)/.test(u) ? 1 : 2;
  timesPerDay = Math.min(6, Math.max(1, timesPerDay));

  // Giờ nhắc
  const SLOT_TIME: Record<string, string> = { morning: '08:00', noon: '12:00', afternoon: '17:00', evening: '20:00' };
  let reminderTimes: string[];
  if (clockTimes.length > 0) {
    reminderTimes = clockTimes.slice(0, 6);
  } else if (slots.length > 0) {
    reminderTimes = slots.map((s) => SLOT_TIME[s.key]);
    if (/truoc (?:khi )?ngu/.test(u) && slots.some((s) => s.key === 'evening')) {
      reminderTimes = reminderTimes.map((t) => (t === '20:00' ? '21:30' : t));
    }
  } else {
    reminderTimes =
      timesPerDay === 1 ? ['08:00'] :
      timesPerDay === 2 ? ['08:00', '20:00'] :
      timesPerDay === 3 ? ['08:00', '12:00', '20:00'] :
      ['07:00', '11:00', '15:00', '19:00', '22:00', '23:00'].slice(0, timesPerDay);
  }
  reminderTimes = Array.from(new Set(reminderTimes)).sort();

  const timing = {
    morning: reminderTimes.some((t) => Number(t.slice(0, 2)) < 11),
    noon: reminderTimes.some((t) => { const h = Number(t.slice(0, 2)); return h >= 11 && h < 16; }),
    evening: reminderTimes.some((t) => Number(t.slice(0, 2)) >= 16),
  };

  const instructions: UsageSchedule['instructions'] = /truoc (?:khi )?an|truoc bua|luc doi/.test(u)
    ? 'before_meal'
    : /trong (?:khi )?an|trong bua|cung bua/.test(u)
      ? 'with_meal'
      : 'after_meal';

  // Số ngày dùng = tổng số lượng / lượng dùng mỗi ngày
  let days: number | undefined;
  const total = parseTotalQuantity(quantity);
  const slotSum = slots.reduce((sum, s) => sum + s.amount, 0);
  const asNeeded = /khi (?:sot|dau|can)/.test(u);
  const perDayAmount = asNeeded
    ? 0
    : slotSum > 0
      ? slotSum
      : dailyAmount > 0
        ? dailyAmount
        : perDose > 0
          ? perDose * timesPerDay
          : 0;
  // Chỉ tính khi đơn vị là viên/gói/ống... (không tính cho chai, lọ, tuýp)
  const countable = quantity ? !/chai|lo\b|tuyp|binh|hop\b/.test(normalize(quantity)) : false;
  if (total && perDayAmount > 0 && countable) {
    const d = Math.round(total / perDayAmount);
    if (d >= 1 && d <= 365) days = d;
  }

  return {
    reminderTimes,
    timing,
    instructions,
    timesPerDay,
    days,
    frequencyLabel: `${timesPerDay} lần/ngày`,
  };
};
