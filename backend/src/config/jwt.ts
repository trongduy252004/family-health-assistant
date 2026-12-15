/**
 * Khoá ký JWT dùng chung cho đăng nhập, middleware xác thực và mã xác nhận xoá của AI agent.
 * Đọc lúc gọi (không đọc lúc nạp module) để luôn lấy giá trị sau khi dotenv đã chạy.
 */
const DEV_FALLBACK_SECRET = 'family_health_secret_key_2026_jwt';
let warned = false;

export const getJwtSecret = (): string => {
  const secret = process.env.JWT_SECRET;
  if (secret) return secret;
  if (!warned) {
    warned = true;
    console.warn('[auth] Chưa đặt biến môi trường JWT_SECRET, đang dùng khoá mặc định chỉ dành cho máy phát triển.');
  }
  return DEV_FALLBACK_SECRET;
};
