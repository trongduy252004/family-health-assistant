import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/common/Button';
import { InputField } from '../../components/common/InputField';
import { colors, typography, spacing, borderRadius } from '../../theme';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthStackParamList } from '../../types';

type Props = NativeStackScreenProps<AuthStackParamList, 'Register'>;

export const RegisterScreen: React.FC<Props> = ({ navigation }) => {
  const { register } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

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
      await register({
        fullName: fullName.trim(),
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        password,
      });
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Đăng ký thất bại. Email/Số điện thoại có thể đã được sử dụng.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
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
});
