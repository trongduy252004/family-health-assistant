import { Platform, Vibration } from 'react-native';

/**
 * Rung trên trình duyệt. Trình duyệt chặn navigator.vibrate (và ghi lỗi ra console)
 * khi người dùng chưa chạm vào trang lần nào, nên bỏ qua lời gọi trong trường hợp đó.
 */
export const webVibrate = (pattern: number | number[]) => {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  const activation = (navigator as any).userActivation;
  if (activation && !activation.hasBeenActive) return;
  try {
    navigator.vibrate(pattern);
  } catch {}
};

/** Dừng rung trên mọi nền tảng. */
export const cancelVibration = () => {
  if (Platform.OS === 'web') {
    webVibrate(0);
    return;
  }
  try {
    Vibration.cancel();
  } catch {}
};
