import { ReceiptScanResult } from '../api/ai.service';

/** Ghép nơi khám + danh sách khoản trên hóa đơn thành ghi chú ngắn gọn */
export const buildReceiptNotes = (scan: ReceiptScanResult): string => {
  const parts: string[] = [];
  if (scan.medicalFacility) parts.push(scan.medicalFacility);
  const items = (scan.items || []).filter((i) => i && i.name);
  if (items.length > 0) {
    const shown = items.slice(0, 6).map((i) =>
      i.amount > 0 ? `${i.name} (${i.amount.toLocaleString('vi-VN')}đ)` : i.name
    );
    if (items.length > 6) shown.push(`+${items.length - 6} khoản khác`);
    parts.push(shown.join(', '));
  }
  return parts.join(' – ').slice(0, 500);
};

/** Lỗi từ API quét hóa đơn → câu thông báo cho người dùng */
export const receiptScanErrorMessage = (e: any): string =>
  e?.response?.data?.message ||
  (e?.code === 'ECONNABORTED'
    ? 'AI phản hồi quá lâu. Ảnh vẫn được giữ, bạn có thể nhập tay.'
    : 'Không đọc được hóa đơn. Ảnh vẫn được giữ, bạn có thể nhập tay.');
