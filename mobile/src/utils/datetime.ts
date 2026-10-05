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
