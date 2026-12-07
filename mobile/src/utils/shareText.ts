import { Platform, Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';

/**
 * Chia sẻ văn bản trên mọi nền tảng.
 * - Điện thoại: bảng chia sẻ của hệ điều hành.
 * - Web: navigator.share nếu trình duyệt hỗ trợ, nếu không thì sao chép vào bộ nhớ tạm.
 * Trả về 'shared' | 'copied' | 'cancelled'.
 */
export async function shareText(title: string, message: string): Promise<'shared' | 'copied' | 'cancelled'> {
  if (Platform.OS === 'web') {
    const nav: any = typeof navigator !== 'undefined' ? navigator : null;
    if (nav?.share) {
      try {
        await nav.share({ title, text: message });
        return 'shared';
      } catch (e: any) {
        if (e?.name === 'AbortError') return 'cancelled';
        // Trình duyệt từ chối chia sẻ: chuyển sang sao chép
      }
    }
    await Clipboard.setStringAsync(message);
    return 'copied';
  }
  const res = await Share.share({ message, title });
  return res.action === Share.dismissedAction ? 'cancelled' : 'shared';
}
