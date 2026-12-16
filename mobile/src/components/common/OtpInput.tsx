import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { colors, typography, spacing, borderRadius } from '../../theme';

interface OtpInputProps {
  value: string;
  onChange: (code: string) => void;
  length?: number;
  autoFocus?: boolean;
  disabled?: boolean;
  /** Gọi khi người dùng bấm phím Enter/Xong ở ô cuối (không tự gửi khi đủ số để còn sửa mã). */
  onSubmit?: () => void;
}

/**
 * Ô nhập mã OTP dùng chung cho đăng ký, quên mật khẩu, khôi phục và xóa tài khoản.
 * Mỗi chữ số là một ô riêng: chạm vào ô nào thì sửa đúng ô đó, xóa lùi về ô trước, dán mã thì điền đủ các ô.
 */
export const OtpInput: React.FC<OtpInputProps> = ({ value, onChange, length = 6, autoFocus, disabled, onSubmit }) => {
  const refs = useRef<any[]>([]);
  const [focused, setFocused] = useState<number | null>(null);
  // Giữ từng ô riêng để xóa một số ở giữa không làm các số sau dồn lên
  const [digits, setCells] = useState<string[]>(() => Array.from({ length }, (_, i) => value[i] || ''));

  useEffect(() => {
    // Màn hình cha đặt lại mã (VD gửi lại OTP, bấm "Xóa mã") thì đồng bộ lại các ô
    if (value !== digits.join('')) setCells(Array.from({ length }, (_, i) => value[i] || ''));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, length]);

  useEffect(() => {
    if (autoFocus) setTimeout(() => refs.current[0]?.focus(), 250);
  }, [autoFocus]);

  const focusAt = (i: number) => refs.current[Math.max(0, Math.min(length - 1, i))]?.focus();

  const setDigits = (next: string[]) => {
    setCells(next);
    onChange(next.join(''));
  };

  const handleChange = (index: number, text: string) => {
    const onlyDigits = text.replace(/[^0-9]/g, '');
    const next = [...digits];
    if (onlyDigits.length > 1) {
      // Dán cả mã hoặc gõ nhanh: điền lần lượt từ ô đang chọn
      const start = onlyDigits.length >= length ? 0 : index;
      onlyDigits.slice(0, length - start).split('').forEach((d, k) => { next[start + k] = d; });
      setDigits(next);
      focusAt(Math.min(length - 1, start + onlyDigits.length));
      return;
    }
    // Ô đã có số: giữ ký tự vừa gõ (khác số cũ) để thay thế
    const typed = onlyDigits.length === 1 ? onlyDigits : '';
    next[index] = typed;
    setDigits(next);
    if (typed && index < length - 1) focusAt(index + 1);
  };

  const handleKeyPress = (index: number, e: { nativeEvent: { key: string } }) => {
    if (e.nativeEvent.key === 'Backspace' && !digits[index] && index > 0) {
      const next = [...digits];
      next[index - 1] = '';
      setDigits(next);
      focusAt(index - 1);
    }
  };

  return (
    <View>
      <View style={styles.row}>
        {digits.map((digit, i) => (
          <TextInput
            key={i}
            ref={(r) => { refs.current[i] = r; }}
            value={digit}
            editable={!disabled}
            onChangeText={(t) => handleChange(i, digit && t.length === 2 ? t.replace(digit, '') || t : t)}
            onKeyPress={(e) => handleKeyPress(i, e)}
            onFocus={() => setFocused(i)}
            onBlur={() => setFocused((f) => (f === i ? null : f))}
            onSubmitEditing={i === length - 1 ? onSubmit : undefined}
            keyboardType="number-pad"
            textContentType={i === 0 ? 'oneTimeCode' : 'none'}
            autoComplete={i === 0 ? 'sms-otp' : 'off'}
            selectTextOnFocus
            maxLength={i === 0 ? length : 2}
            caretHidden={Platform.OS !== 'web'}
            accessibilityLabel={`Chữ số thứ ${i + 1} của mã OTP`}
            style={[
              styles.cell,
              digit ? styles.cellFilled : null,
              focused === i ? styles.cellFocused : null,
            ]}
          />
        ))}
      </View>
      <View style={styles.footer}>
        <Text style={styles.hint}>Chạm vào ô bất kỳ để sửa, hoặc dán mã 6 số</Text>
        {digits.some(Boolean) && !disabled && (
          <TouchableOpacity
            onPress={() => { setDigits(Array.from({ length }, () => '')); focusAt(0); }}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={styles.clear}>Xóa mã</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    marginVertical: spacing.sm,
  },
  cell: {
    flex: 1,
    // Ô nhập trên web có chiều rộng tối thiểu riêng; đặt 0 để 6 ô luôn vừa khung
    minWidth: 0,
    width: 0,
    maxWidth: 50,
    height: 54,
    borderRadius: borderRadius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    textAlign: 'center',
    ...typography.h2,
    fontWeight: '700',
    color: colors.primaryDark,
    padding: 0,
  },
  cellFilled: {
    borderColor: colors.primary,
    backgroundColor: '#E8F5E9',
  },
  cellFocused: {
    borderColor: colors.primary,
    borderWidth: 2,
    backgroundColor: '#FFFFFF',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  hint: {
    ...typography.caption,
    color: colors.textSecondary,
    flex: 1,
  },
  clear: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '700',
    marginLeft: spacing.sm,
  },
});
