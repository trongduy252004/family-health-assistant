/**
 * Utility functions for Vietnamese Date & Time formatting (UTC+7 / Asia/Ho_Chi_Minh)
 * Chuẩn định dạng: giờ:phút:giây ngày tháng năm
 */

export const parseVietnamDate = (dateInput?: string | Date | number | null): Date | null => {
  if (!dateInput) return null;
  if (dateInput instanceof Date) {
    return isNaN(dateInput.getTime()) ? null : dateInput;
  }
  const str = String(dateInput).trim();
  if (!str) return null;
  // Match YYYY-MM-DD
  const ymdMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (ymdMatch) {
    return new Date(Number(ymdMatch[1]), Number(ymdMatch[2]) - 1, Number(ymdMatch[3]), 12, 0, 0);
  }
  // Match DD/MM/YYYY
  const dmyMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmyMatch) {
    return new Date(Number(dmyMatch[3]), Number(dmyMatch[2]) - 1, Number(dmyMatch[1]), 12, 0, 0);
  }
  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
};

export const getVietnamDate = (dateInput?: string | Date | number | null): Date => {
  const parsed = parseVietnamDate(dateInput);
  return parsed || new Date();
};

/**
 * Định dạng: HH:mm DD/MM/YYYY (Ví dụ: 11:16 03/10/2026)
 */
export const formatDateTimeVN = (dateInput?: string | Date | number | null): string => {
  if (!dateInput) return '';
  const d = parseVietnamDate(dateInput);
  if (!d) return '';

  try {
    const formatter = new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour12: false,
    });
    return formatter.format(d).replace(',', '');
  } catch (e) {
    const utc = d.getTime() + d.getTimezoneOffset() * 60000;
    const vnDate = new Date(utc + 7 * 3600000);
    const hh = String(vnDate.getHours()).padStart(2, '0');
    const mm = String(vnDate.getMinutes()).padStart(2, '0');
    const DD = String(vnDate.getDate()).padStart(2, '0');
    const MM = String(vnDate.getMonth() + 1).padStart(2, '0');
    const YYYY = vnDate.getFullYear();
    return `${hh}:${mm} ${DD}/${MM}/${YYYY}`;
  }
};

/**
 * Định dạng có từ nối: HH:mm ngày DD/MM/YYYY (Ví dụ: 11:16 ngày 03/10/2026)
 */
export const formatDateTimeVNWithText = (dateInput?: string | Date | number | null): string => {
  if (!dateInput) return '';
  const d = parseVietnamDate(dateInput);
  if (!d) return '';

  try {
    const timeFormatter = new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const dateFormatter = new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
    return `${timeFormatter.format(d)} ngày ${dateFormatter.format(d)}`;
  } catch (e) {
    const utc = d.getTime() + d.getTimezoneOffset() * 60000;
    const vnDate = new Date(utc + 7 * 3600000);
    const hh = String(vnDate.getHours()).padStart(2, '0');
    const mm = String(vnDate.getMinutes()).padStart(2, '0');
    const DD = String(vnDate.getDate()).padStart(2, '0');
    const MM = String(vnDate.getMonth() + 1).padStart(2, '0');
    const YYYY = vnDate.getFullYear();
    return `${hh}:${mm} ngày ${DD}/${MM}/${YYYY}`;
  }
};

/**
 * Định dạng chỉ ngày: DD/MM/YYYY (Ví dụ: 03/10/2026)
 */
export const formatDateVN = (dateInput?: string | Date | number | null): string => {
  if (!dateInput) return '';
  const d = parseVietnamDate(dateInput);
  if (!d) return '';

  try {
    const formatter = new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
    return formatter.format(d);
  } catch (e) {
    const utc = d.getTime() + d.getTimezoneOffset() * 60000;
    const vnDate = new Date(utc + 7 * 3600000);
    const DD = String(vnDate.getDate()).padStart(2, '0');
    const MM = String(vnDate.getMonth() + 1).padStart(2, '0');
    const YYYY = vnDate.getFullYear();
    return `${DD}/${MM}/${YYYY}`;
  }
};

/**
 * Định dạng ngày chi tiết: ngày DD tháng MM, YYYY (Ví dụ: ngày 15 tháng 05, 1982)
 */
export const formatDateVNDetailed = (dateInput?: string | Date | number | null): string => {
  if (!dateInput) return '';
  const d = parseVietnamDate(dateInput);
  if (!d) return '';

  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return `ngày ${pad(d.getDate())} tháng ${pad(d.getMonth() + 1)}, ${d.getFullYear()}`;
};

/**
 * Định dạng chỉ giờ: HH:mm (Ví dụ: 11:16)
 */
export const formatTimeVN = (dateInput?: string | Date | number | null): string => {
  if (!dateInput) return '';
  const d = parseVietnamDate(dateInput);
  if (!d) return '';

  try {
    const formatter = new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    return formatter.format(d);
  } catch (e) {
    const utc = d.getTime() + d.getTimezoneOffset() * 60000;
    const vnDate = new Date(utc + 7 * 3600000);
    const hh = String(vnDate.getHours()).padStart(2, '0');
    const mm = String(vnDate.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }
};

/**
 * Định dạng giờ ngắn: HH:mm (Ví dụ: 11:16)
 */
export const formatTimeShortVN = (dateInput?: string | Date | number | null): string => {
  if (!dateInput) return '';
  const d = parseVietnamDate(dateInput);
  if (!d) return '';

  try {
    const formatter = new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    return formatter.format(d);
  } catch (e) {
    const utc = d.getTime() + d.getTimezoneOffset() * 60000;
    const vnDate = new Date(utc + 7 * 3600000);
    const hh = String(vnDate.getHours()).padStart(2, '0');
    const mm = String(vnDate.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }
};

/**
 * Định dạng thời gian linh hoạt cho thông báo & nội dung:
 * - Thời gian < 24 giờ: Hiển thị dạng thời gian tương đối (ví dụ: "Vừa xong", "15 phút trước", "2 giờ trước", "5 giờ trước")
 * - Thời gian ≥ 24 giờ (Hơn 1 ngày): Chuyển sang định dạng ngày tháng năm cụ thể (ví dụ: "DD/MM/YYYY" hoặc "DD/MM/YYYY HH:mm")
 */
export const formatSmartRelativeTimeVN = (
  dateInput?: string | Date | number | null,
  includeTimeIfAbsolute: boolean = false
): string => {
  if (!dateInput) return '';
  const d = parseVietnamDate(dateInput);
  if (!d) return '';

  const now = new Date();
  const diffMs = now.getTime() - d.getTime();

  // Nếu thời điểm là trong tương lai
  if (diffMs < 0) {
    const diffFutureMs = Math.abs(diffMs);
    if (diffFutureMs < 60 * 1000) return 'Vừa xong';
    if (diffFutureMs < 60 * 60 * 1000) {
      const minutes = Math.floor(diffFutureMs / (60 * 1000));
      return `sau ${minutes} phút`;
    }
    if (diffFutureMs < 24 * 60 * 60 * 1000) {
      const hours = Math.floor(diffFutureMs / (60 * 60 * 1000));
      return `sau ${hours} giờ`;
    }
    return formatDateVN(d);
  }

  // < 24 giờ: Thời gian tương đối
  const ONE_MINUTE = 60 * 1000;
  const ONE_HOUR = 60 * ONE_MINUTE;
  const ONE_DAY = 24 * ONE_HOUR;

  if (diffMs < ONE_MINUTE) {
    return 'Vừa xong';
  }

  if (diffMs < ONE_HOUR) {
    const minutes = Math.floor(diffMs / ONE_MINUTE);
    return `${minutes} phút trước`;
  }

  if (diffMs < ONE_DAY) {
    const hours = Math.floor(diffMs / ONE_HOUR);
    return `${hours} giờ trước`;
  }

  // ≥ 24 giờ (Hơn 1 ngày): Định dạng ngày tháng năm cụ thể DD/MM/YYYY hoặc DD/MM/YYYY HH:mm
  if (includeTimeIfAbsolute) {
    return formatDateTimeVN(d);
  }
  return formatDateVN(d);
};

export interface ReminderDateRange {
  startDate?: Date;
  endDate?: Date;
}

export const getReminderDateRange = (rem: any): ReminderDateRange => {
  if (!rem) return {};
  let startDate: Date | undefined = undefined;
  let endDate: Date | undefined = undefined;

  const rawStart = rem.start_date || rem.startDate;
  if (rawStart) {
    if (typeof rawStart === 'string' && rawStart.includes('/')) {
      const [d, m, y] = rawStart.split('/');
      const p = new Date(parseInt(y, 10), parseInt(m, 10) - 1, parseInt(d, 10));
      if (!isNaN(p.getTime())) startDate = p;
    } else {
      const p = new Date(rawStart);
      if (!isNaN(p.getTime())) startDate = p;
    }
  }

  const rawEnd = rem.end_date || rem.endDate;
  if (rawEnd) {
    if (typeof rawEnd === 'string' && rawEnd.includes('/')) {
      const [d, m, y] = rawEnd.split('/');
      const p = new Date(parseInt(y, 10), parseInt(m, 10) - 1, parseInt(d, 10));
      if (!isNaN(p.getTime())) endDate = p;
    } else {
      const p = new Date(rawEnd);
      if (!isNaN(p.getTime())) endDate = p;
    }
  }

  if (rem.notes) {
    const match = rem.notes.match(/\[Hạn:\s*([^~\]\s]+)(?:\s*~\s*([^\]\s]+))?\]/);
    if (match) {
      const sStr = match[1]?.trim();
      const eStr = match[2]?.trim();

      if (sStr && sStr !== 'Hôm nay' && !startDate) {
        if (sStr.includes('/')) {
          const [d, m, y] = sStr.split('/');
          const p = new Date(parseInt(y, 10), parseInt(m, 10) - 1, parseInt(d, 10));
          if (!isNaN(p.getTime())) startDate = p;
        } else if (sStr.includes('-')) {
          const p = new Date(sStr);
          if (!isNaN(p.getTime())) startDate = p;
        }
      }

      if (eStr && !endDate) {
        if (eStr.includes('/')) {
          const [d, m, y] = eStr.split('/');
          const p = new Date(parseInt(y, 10), parseInt(m, 10) - 1, parseInt(d, 10));
          if (!isNaN(p.getTime())) endDate = p;
        } else if (eStr.includes('-')) {
          const p = new Date(eStr);
          if (!isNaN(p.getTime())) endDate = p;
        }
      }
    }
  }

  if (!startDate && rem.created_at) {
    const p = new Date(rem.created_at);
    if (!isNaN(p.getTime())) startDate = p;
  }

  return { startDate, endDate };
};

export const isDateWithinRange = (targetDate: Date, startDate?: Date, endDate?: Date): boolean => {
  const targetDay = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate()).getTime();

  if (startDate) {
    const startDay = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate()).getTime();
    if (targetDay < startDay) return false;
  }

  if (endDate) {
    const endDay = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate()).getTime();
    if (targetDay > endDay) return false;
  }

  return true;
};

export const isReminderActiveOnDate = (rem: any, targetDate: Date): boolean => {
  if (!rem) return false;
  if (rem.is_active === false) return false;

  const { startDate, endDate } = getReminderDateRange(rem);

  if (!isDateWithinRange(targetDate, startDate, endDate)) {
    return false;
  }

  const freq = rem.frequency_type || 'daily';

  if (freq === 'none') {
    if (!startDate) return true;
    const targetYMD = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, '0')}-${String(targetDate.getDate()).padStart(2, '0')}`;
    const startYMD = `${startDate.getFullYear()}-${String(startDate.getMonth() + 1).padStart(2, '0')}-${String(startDate.getDate()).padStart(2, '0')}`;
    return targetYMD === startYMD;
  }

  if (freq === 'daily') {
    return true;
  }

  if (freq === 'weekly') {
    if (!startDate) return true;
    return targetDate.getDay() === startDate.getDay();
  }

  if (freq === 'monthly') {
    if (!startDate) return true;
    return targetDate.getDate() === startDate.getDate();
  }

  if (freq === 'custom') {
    const customDays: number[] = rem.custom_days || rem.customDays || [];
    if (customDays.length === 0) return true;
    return customDays.includes(targetDate.getDay());
  }

  return true;
};


