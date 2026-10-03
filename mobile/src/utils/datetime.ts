/**
 * Utility functions for Vietnamese Date & Time formatting (UTC+7 / Asia/Ho_Chi_Minh)
 * Chuẩn định dạng: giờ:phút:giây ngày tháng năm
 */

export const getVietnamDate = (dateInput?: string | Date | number | null): Date => {
  if (!dateInput) return new Date();
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return new Date();
  return d;
};

/**
 * Định dạng: HH:mm:ss DD/MM/YYYY (Ví dụ: 11:16:53 03/10/2026)
 */
export const formatDateTimeVN = (dateInput?: string | Date | number | null): string => {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return String(dateInput);

  try {
    const formatter = new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour12: false,
    });
    // vi-VN format produces "11:16:53 03/10/2026"
    return formatter.format(d).replace(',', '');
  } catch (e) {
    const utc = d.getTime() + d.getTimezoneOffset() * 60000;
    const vnDate = new Date(utc + 7 * 3600000);
    const hh = String(vnDate.getHours()).padStart(2, '0');
    const mm = String(vnDate.getMinutes()).padStart(2, '0');
    const ss = String(vnDate.getSeconds()).padStart(2, '0');
    const DD = String(vnDate.getDate()).padStart(2, '0');
    const MM = String(vnDate.getMonth() + 1).padStart(2, '0');
    const YYYY = vnDate.getFullYear();
    return `${hh}:${mm}:${ss} ${DD}/${MM}/${YYYY}`;
  }
};

/**
 * Định dạng có từ nối: HH:mm:ss ngày DD/MM/YYYY (Ví dụ: 11:16:53 ngày 03/10/2026)
 */
export const formatDateTimeVNWithText = (dateInput?: string | Date | number | null): string => {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return String(dateInput);

  try {
    const timeFormatter = new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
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
    const ss = String(vnDate.getSeconds()).padStart(2, '0');
    const DD = String(vnDate.getDate()).padStart(2, '0');
    const MM = String(vnDate.getMonth() + 1).padStart(2, '0');
    const YYYY = vnDate.getFullYear();
    return `${hh}:${mm}:${ss} ngày ${DD}/${MM}/${YYYY}`;
  }
};

/**
 * Định dạng chỉ ngày: DD/MM/YYYY (Ví dụ: 03/10/2026)
 */
export const formatDateVN = (dateInput?: string | Date | number | null): string => {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return String(dateInput);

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
 * Định dạng chỉ giờ: HH:mm:ss (Ví dụ: 11:16:53)
 */
export const formatTimeVN = (dateInput?: string | Date | number | null): string => {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return String(dateInput);

  try {
    const formatter = new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    return formatter.format(d);
  } catch (e) {
    const utc = d.getTime() + d.getTimezoneOffset() * 60000;
    const vnDate = new Date(utc + 7 * 3600000);
    const hh = String(vnDate.getHours()).padStart(2, '0');
    const mm = String(vnDate.getMinutes()).padStart(2, '0');
    const ss = String(vnDate.getSeconds()).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }
};

/**
 * Định dạng giờ ngắn: HH:mm (Ví dụ: 11:16)
 */
export const formatTimeShortVN = (dateInput?: string | Date | number | null): string => {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return String(dateInput);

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
