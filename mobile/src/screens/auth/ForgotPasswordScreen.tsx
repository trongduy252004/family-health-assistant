import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { authService } from '../../api/auth.service';
import { Button } from '../../components/common/Button';
import { InputField } from '../../components/common/InputField';
import { colors, typography, spacing, borderRadius } from '../../theme';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthStackParamList } from '../../types';

type Props = NativeStackScreenProps<AuthStackParamList, 'ForgotPassword'>;

export const ForgotPasswordScreen: React.FC<Props> = ({ navigation }) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [previewOtp, setPreviewOtp] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSendOtp = async () => {
    if (!email.trim()) {
      setErrorMsg('Vui lòng nhập email tài khoản của bạn.');
      return;
    }
    setErrorMsg('');
    setLoading(true);
    try {
      const res = await authService.forgotPassword(email.trim());
      if (res.previewOtp) {
        setPreviewOtp(res.previewOtp);
      }
      setStep(2);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Không tìm thấy tài khoản với email này.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (otpCode.length !== 6) {
      setErrorMsg('Vui lòng nhập đúng 6 chữ số mã OTP.');
      return;
    }
    setErrorMsg('');
    setLoading(true);
    try {
      await authService.verifyForgotPasswordOtp(email.trim(), otpCode.trim());
      setStep(3);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Mã OTP không đúng hoặc đã hết hạn.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!newPassword || newPassword.length < 8) {
      setErrorMsg('Mật khẩu mới phải có ít nhất 8 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Mật khẩu xác nhận không trùng khớp.');
      return;
    }
    setErrorMsg('');
    setLoading(true);
    try {
      await authService.resetPassword(email.trim(), otpCode.trim(), newPassword);
      Alert.alert('Thành công', 'Đổi mật khẩu thành công! Vui lòng đăng nhập lại.', [
        { text: 'Đăng nhập', onPress: () => navigation.navigate('Login') },
      ]);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Đặt lại mật khẩu thất bại.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backText}>‹ Quay lại Đăng nhập</Text>
        </TouchableOpacity>

        <View style={styles.cardForm}>
          <Text style={styles.formTitle}>Khôi phục Mật Khẩu</Text>
          <Text style={styles.formSubtitle}>
            {step === 1 && 'Bước 1: Nhập email để nhận mã xác thực OTP 6 chữ số.'}
            {step === 2 && 'Bước 2: Nhập mã OTP đã được gửi đến email.'}
            {step === 3 && 'Bước 3: Đặt mật khẩu mới cho tài khoản của bạn.'}
          </Text>

          {errorMsg ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>⚠️ {errorMsg}</Text>
            </View>
          ) : null}

          {step === 1 && (
            <View>
              <InputField
                label="Email đăng ký *"
                placeholder="VD: nguyenvana@gmail.com"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
              />
              <Button
                title="Gửi mã OTP xác thực"
                onPress={handleSendOtp}
                loading={loading}
                style={styles.submitBtn}
              />
            </View>
          )}

          {step === 2 && (
            <View>
              {previewOtp ? (
                <View style={styles.otpBox}>
                  <Text style={styles.otpText}>Mã OTP thử nghiệm: {previewOtp}</Text>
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
                label="Mã OTP 6 chữ số *"
                placeholder="Nhập 6 số..."
                value={otpCode}
                onChangeText={(val) => setOtpCode(val.replace(/[^0-9]/g, '').slice(0, 6))}
                keyboardType="number-pad"
                maxLength={6}
                autoFocus
              />

              <Button
                title="Xác thực OTP"
                onPress={handleVerifyOtp}
                loading={loading}
                style={styles.submitBtn}
              />
            </View>
          )}

          {step === 3 && (
            <View>
              <InputField
                label="Mật khẩu mới *"
                placeholder="Tối thiểu 8 ký tự"
                value={newPassword}
                onChangeText={setNewPassword}
                isPassword
              />

              <InputField
                label="Xác nhận mật khẩu mới *"
                placeholder="Nhập lại mật khẩu mới"
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                isPassword
              />

              <Button
                title="Đặt lại mật khẩu"
                onPress={handleResetPassword}
                loading={loading}
                style={styles.submitBtn}
              />
            </View>
          )}
        </View>
      </ScrollView>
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
  otpBox: {
    backgroundColor: colors.primaryLight,
    padding: spacing.sm,
    borderRadius: borderRadius.md,
    marginBottom: spacing.md,
    alignItems: 'center',
  },
  otpText: {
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
  submitBtn: {
    marginTop: spacing.md,
  },
});
