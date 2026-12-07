import React, { useContext } from 'react';
import { Modal as RNModal, ModalProps, StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { ToastHost } from '../../context/ToastContext';

/**
 * Modal dùng chung cho toàn app, tự chừa vùng an toàn (thanh trạng thái, tai thỏ, Dynamic Island,
 * vạch vuốt ở đáy màn hình). Modal của React Native mở trong một cửa sổ riêng nên không hưởng
 * vùng an toàn của màn hình bên dưới.
 *
 * Phần đệm được gắn vào chính phần tử con đầu tiên (lớp nền mờ hoặc khung màn hình), nhờ vậy màu
 * nền của lớp đó vẫn phủ kín cả vùng thanh trạng thái. Truyền safeArea={false} để tự xử lý.
 */
export interface SafeModalProps extends ModalProps {
  safeArea?: boolean;
}

export const Modal: React.FC<SafeModalProps> = ({ safeArea = true, children, ...rest }) => {
  const insets = useContext(SafeAreaInsetsContext);
  const top = insets?.top ?? 0;
  const bottom = insets?.bottom ?? 0;

  let content: React.ReactNode = children;
  if (safeArea && (top > 0 || bottom > 0)) {
    const pad = { paddingTop: top, paddingBottom: bottom };
    const items = React.Children.toArray(children);
    const only = items.length === 1 ? items[0] : null;
    if (React.isValidElement(only) && only.type !== React.Fragment) {
      const el = only as React.ReactElement<{ style?: unknown }>;
      content = React.cloneElement(el, { style: [el.props.style, pad] });
    } else {
      content = <View style={[styles.fill, pad]}>{children}</View>;
    }
  }

  return (
    <RNModal {...rest}>
      {content}
      {/* Toast gọi từ trong Modal phải vẽ ngay trong Modal, nếu không sẽ bị Modal che mất */}
      {rest.visible !== false && <ToastHost />}
    </RNModal>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1 },
});

export default Modal;
