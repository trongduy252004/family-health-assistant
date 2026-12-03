import { Alert, Platform } from 'react-native';
import type { AlertButton } from 'react-native';

/**
 * Trên Web, react-native-web để Alert.alert là hàm rỗng nên mọi thông báo kiểm tra dữ liệu,
 * thông báo lỗi và thông báo thành công đều không hiện ra. Hàm này thay Alert.alert bằng
 * hộp thoại của trình duyệt để hành vi trên Web giống trên điện thoại.
 */
export const installWebAlertPolyfill = () => {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;

  Alert.alert = (title: string, message?: string, buttons?: AlertButton[]) => {
    const text = [title, message].filter(Boolean).join('\n\n');
    const list = buttons && buttons.length > 0 ? buttons : [];

    // Một nút hoặc không có nút: chỉ thông báo rồi chạy hành động của nút đó
    if (list.length <= 1) {
      window.alert(text);
      list[0]?.onPress?.();
      return;
    }

    const cancel = list.find((b) => b.style === 'cancel');
    const actions = list.filter((b) => b !== cancel);

    // Một nút hủy và một nút hành động: dùng hộp thoại xác nhận
    if (actions.length === 1) {
      if (window.confirm(text)) actions[0].onPress?.();
      else cancel?.onPress?.();
      return;
    }

    // Nhiều lựa chọn: cho người dùng nhập số thứ tự lựa chọn
    const menu = actions.map((b, i) => `${i + 1}. ${b.text ?? ''}`).join('\n');
    const answer = window.prompt(`${text}\n\n${menu}\n\nNhập số thứ tự lựa chọn:`, '1');
    const index = answer ? Number.parseInt(answer, 10) - 1 : -1;
    if (index >= 0 && index < actions.length) actions[index].onPress?.();
    else cancel?.onPress?.();
  };
};
