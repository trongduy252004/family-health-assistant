import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  Modal,
  Alert,
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { authService } from '../../api/auth.service';
import { Button } from '../../components/common/Button';
import { InputField } from '../../components/common/InputField';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthStackParamList } from '../../types';

type Props = NativeStackScreenProps<AuthStackParamList, 'Register'>;

export const RegisterScreen: React.FC<Props> = ({ navigation }) => {
  const { register, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // OTP Modal State
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpLoading, setOtpLoading] = useState(false);
  const [previewOtp, setPreviewOtp] = useState('');

  const handleRegister = async () => {
    if (!fullName.trim()) {
      setErrorMsg('Vui lòng nhập họ và tên.');
      return;
    }
    if (!email.trim() && !phone.trim()) {
      setErrorMsg('Vui lòng cung cấp Email hoặc Số điện thoại.');
      return;
    }
    if (!password) {
      setErrorMsg('Vui lòng nhập mật khẩu.');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('Mật khẩu phải chứa ít nhất 8 ký tự.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Xác nhận mật khẩu không trùng khớp.');
      return;
    }

    setErrorMsg('');
    setLoading(true);
    try {
      const targetAccount = email.trim() || phone.trim();
      const res = await authService.register({
        fullName: fullName.trim(),
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        password,
      });

      if (res.requiresOtp || res.requireOtp || res.otpCode || res.previewOtp) {
        setPreviewOtp(res.otpCode || res.previewOtp || '');
        setShowOtpModal(true);
      } else {
        await refreshProfile();
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Đăng ký thất bại. Email/Số điện thoại có thể đã được sử dụng.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (otpCode.length !== 6) {
      Alert.alert('Lỗi', 'Vui lòng nhập mã OTP 6 chữ số');
      return;
    }
    setOtpLoading(true);
    try {
      const targetAccount = email.trim() || phone.trim();
      await authService.verifyRegisterOtp(targetAccount, otpCode);
      setShowOtpModal(false);
      await refreshProfile();
    } catch (err: any) {
      Alert.alert('Xác thực thất bại', err?.response?.data?.message || 'Mã OTP không hợp lệ hoặc đã hết hạn');
    } finally {
      setOtpLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backText}>‹ Quay lại Đăng nhập</Text>
        </TouchableOpacity>

        <View style={styles.cardForm}>
          <Text style={styles.formTitle}>Tạo tài khoản mới</Text>
          <Text style={styles.formSubtitle}>Bắt đầu chăm sóc sức khỏe cho bản thân và gia đình</Text>

          {errorMsg ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>⚠️ {errorMsg}</Text>
            </View>
          ) : null}

          <InputField
            label="Họ và tên *"
            placeholder="VD: Nguyễn Văn A"
            value={fullName}
            onChangeText={setFullName}
          />

          <InputField
            label="Email"
            placeholder="VD: nguyenvana@gmail.com"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />

          <InputField
            label="Số điện thoại"
            placeholder="VD: 0912345678"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
          />

          <InputField
            label="Mật khẩu *"
            placeholder="Tối thiểu 8 ký tự"
            value={password}
            onChangeText={setPassword}
            isPassword
          />

          <InputField
            label="Xác nhận mật khẩu *"
            placeholder="Nhập lại mật khẩu"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            isPassword
          />

          <Button
            title="Đăng ký tài khoản"
            onPress={handleRegister}
            loading={loading}
            style={styles.submitBtn}
          />
        </View>
      </ScrollView>

      {/* OTP Verification Modal */}
      <Modal visible={showOtpModal} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, shadows.medium]}>
            <Text style={styles.modalTitle}>Xác thực mã OTP</Text>
            <Text style={styles.modalSub}>
              Mã OTP 6 chữ số đã được gửi đến email/số điện thoại của bạn.
            </Text>

            {previewOtp ? (
              <View style={styles.otpPreviewBox}>
                <Text style={styles.otpPreviewText}>Mã OTP thử nghiệm: {previewOtp}</Text>
              </View>
            ) : null}

            {/* 6 Individual Digit Cells matching Figma: xac-thuc-otp */}
            <View style={styles.otpBoxesRow}>
              {[0, 1, 2, 3, 4, 5].map((index) => {
                const digit = otpCode[index] || '';
                const isFocused = otpCode.length === index;
                return (
                  <View
                    key={index}
                    style={[
                      styles.otpBoxCell,
                      digit ? styles.otpBoxCellFilled : null,
                      isFocused ? styles.otpBoxCellFocused : null,
                    ]}
                  >
                    <Text style={styles.otpDigitText}>{digit}</Text>
                  </View>
                );
              })}
            </View>

            <InputField
              label="Nhập mã OTP 6 chữ số"
              placeholder="Nhập 6 số..."
              value={otpCode}
              onChangeText={(val) => setOtpCode(val.replace(/[^0-9]/g, '').slice(0, 6))}
              keyboardType="number-pad"
              maxLength={6}
              autoFocus
            />

            <View style={styles.modalActions}>
              <Button
                title="Hủy"
                variant="outline"
                onPress={() => setShowOtpModal(false)}
                style={{ flex: 1, marginRight: spacing.xs }}
              />
              <Button
                title="Xác nhận"
                onPress={handleVerifyOtp}
                loading={otpLoading}
                style={{ flex: 1, marginLeft: spacing.xs }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    padding: spacing.lg,
    justifyContent: 'center',
  },
  backBtn: {
    marginBottom: spacing.md,
  },
  backText: {
    ...typography.bodyBold,
    color: colors.primary,
  },
  cardForm: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  formTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  formSubtitle: {
    ...typography.bodyRegular,
    color: colors.textSecondary,
    marginBottom: spacing.md,
    marginTop: spacing.xs,
  },
  errorBox: {
    backgroundColor: colors.statusDangerBg,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.md,
  },
  errorText: {
    ...typography.bodyRegular,
    color: colors.error,
  },
  submitBtn: {
    marginTop: spacing.md,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: spacing.md,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
  },
  modalTitle: {
    ...typography.h3,
    color: colors.primary,
    textAlign: 'center',
  },
  modalSub: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
    marginVertical: spacing.xs,
    marginBottom: spacing.md,
  },
  otpPreviewBox: {
    backgroundColor: colors.primaryLight,
    padding: spacing.xs + 4,
    borderRadius: borderRadius.md,
    marginBottom: spacing.md,
    alignItems: 'center',
  },
  otpPreviewText: {
    ...typography.bodyBold,
    color: colors.primaryDark,
  },
  otpBoxesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: spacing.md,
  },
  otpBoxCell: {
    width: 44,
    height: 50,
    borderRadius: borderRadius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpBoxCellFilled: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  otpBoxCellFocused: {
    borderColor: colors.primaryDark,
    borderWidth: 2,
  },
  otpDigitText: {
    ...typography.h2,
    color: colors.primaryDark,
  },
  modalActions: {
    flexDirection: 'row',
    marginTop: spacing.md,
  },
});
