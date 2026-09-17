import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Platform,
  Modal,
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { authService } from '../../api/auth.service';
import { Button } from '../../components/common/Button';
import { InputField } from '../../components/common/InputField';
import { ChangePasswordModal } from './ChangePasswordModal';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';

export const ProfileScreen: React.FC = () => {
  const { user, refreshProfile, logout } = useAuth();
  const { showSuccess, showError } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);

  // Form fields matching Figma: cai-dat-tai-khoan
  const [fullName, setFullName] = useState(user?.fullName || user?.full_name || '');
  const [dateOfBirth, setDateOfBirth] = useState(
    user?.dateOfBirth || user?.date_of_birth
      ? String(user.dateOfBirth || user.date_of_birth).split('T')[0]
      : ''
  );
  const [gender, setGender] = useState<'male' | 'female' | 'other'>(user?.gender || 'male');
  const [bloodType, setBloodType] = useState(user?.bloodType || user?.blood_type || 'O');
  const [height, setHeight] = useState(user?.height ? String(user.height) : '');
  const [weight, setWeight] = useState(user?.weight ? String(user.weight) : '');
  const [allergies, setAllergies] = useState(user?.allergies || '');
  const [underlyingConditions, setUnderlyingConditions] = useState(
    user?.underlyingConditions || user?.underlying_conditions || ''
  );

  useEffect(() => {
    if (user) {
      setFullName(user.fullName || user.full_name || '');
      setDateOfBirth(
        user.dateOfBirth || user.date_of_birth
          ? String(user.dateOfBirth || user.date_of_birth).split('T')[0]
          : ''
      );
      setGender(user.gender || 'male');
      setBloodType(user.bloodType || user.blood_type || 'O');
      setHeight(user.height ? String(user.height) : '');
      setWeight(user.weight ? String(user.weight) : '');
      setAllergies(user.allergies || '');
      setUnderlyingConditions(user.underlyingConditions || user.underlying_conditions || '');
    }
  }, [user]);

  // Calculate BMI
  const hM = Number(height) > 0 ? Number(height) / 100 : 0;
  const wKg = Number(weight) > 0 ? Number(weight) : 0;
  const calculatedBmi = hM > 0 && wKg > 0 ? (wKg / (hM * hM)).toFixed(1) : null;

  const handleUpdateProfile = async () => {
    if (!fullName.trim()) {
      showError('Họ và tên không được để trống.');
      return;
    }

    setLoading(true);
    try {
      await authService.updateProfile({
        fullName: fullName.trim(),
        dateOfBirth: dateOfBirth.trim() || undefined,
        gender,
        bloodType: bloodType.trim() || undefined,
        height: height ? Number(height) : undefined,
        weight: weight ? Number(weight) : undefined,
        allergies: allergies.trim() || undefined,
        underlyingConditions: underlyingConditions.trim() || undefined,
      });

      showSuccess('Đã cập nhật hồ sơ cá nhân thành công!');
      await refreshProfile();
    } catch (e: any) {
      showError(e?.response?.data?.message || 'Không thể cập nhật hồ sơ.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setShowLogoutModal(true);
  };

  const confirmLogout = async () => {
    setShowLogoutModal(false);
    await logout();
  };

  return (
    <View style={styles.container}>
      {/* Header bar */}
      <View style={[styles.header, shadows.soft]}>
        <Text style={styles.headerTitle}>Hồ sơ Cá nhân & Cài đặt</Text>
        <Text style={styles.headerSub}>Quản lý thông tin sức khỏe của bạn</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {/* Avatar & User summary matching Figma */}
        <View style={styles.avatarSection}>
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarText}>
              {fullName ? fullName.charAt(0).toUpperCase() : 'U'}
            </Text>
            <View style={styles.cameraBadge}>
              <Text style={styles.cameraIcon}>📷</Text>
            </View>
          </View>
          <Text style={styles.userName}>{fullName || 'Người dùng'}</Text>
          <Text style={styles.userEmail}>{user?.email || user?.phone || 'Chưa cập nhật tài khoản'}</Text>

          {calculatedBmi ? (
            <View style={styles.bmiBadge}>
              <Text style={styles.bmiBadgeText}>
                BMI: {calculatedBmi} kg/m² •{' '}
                {Number(calculatedBmi) < 18.5
                  ? 'Gầy'
                  : Number(calculatedBmi) < 24.9
                  ? 'Bình thường'
                  : 'Tiền béo phì'}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Section: Thông tin cá nhân cơ bản */}
        <View style={[styles.cardSection, shadows.soft]}>
          <Text style={styles.sectionTitle}>Thông tin nhận dạng</Text>

          <InputField
            label="Họ và tên *"
            placeholder="VD: Nguyễn Văn A"
            value={fullName}
            onChangeText={setFullName}
          />

          <InputField
            label="Ngày sinh (YYYY-MM-DD)"
            placeholder="VD: 1990-05-20"
            value={dateOfBirth}
            onChangeText={setDateOfBirth}
          />

          <Text style={styles.fieldLabel}>Giới tính:</Text>
          <View style={styles.genderRow}>
            {(['male', 'female', 'other'] as const).map((g) => (
              <TouchableOpacity
                key={g}
                style={[styles.genderPill, gender === g && styles.genderPillActive]}
                onPress={() => setGender(g)}
              >
                <Text style={[styles.genderText, gender === g && styles.genderTextActive]}>
                  {g === 'male' ? 'Nam' : g === 'female' ? 'Nữ' : 'Khác'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Section: Chỉ số thể trạng & Y tế */}
        <View style={[styles.cardSection, shadows.soft]}>
          <Text style={styles.sectionTitle}>Chỉ số Thể trạng & Nhóm máu</Text>

          <View style={styles.rowTwo}>
            <InputField
              label="Chiều cao (cm)"
              placeholder="VD: 172"
              keyboardType="numeric"
              value={height}
              onChangeText={setHeight}
              containerStyle={styles.halfCol}
            />
            <InputField
              label="Cân nặng (kg)"
              placeholder="VD: 65"
              keyboardType="numeric"
              value={weight}
              onChangeText={setWeight}
              containerStyle={styles.halfCol}
            />
          </View>

          <Text style={styles.fieldLabel}>Nhóm máu:</Text>
          <View style={styles.bloodRow}>
            {['A', 'B', 'AB', 'O'].map((b) => (
              <TouchableOpacity
                key={b}
                style={[styles.bloodPill, bloodType === b && styles.bloodPillActive]}
                onPress={() => setBloodType(b)}
              >
                <Text style={[styles.bloodText, bloodType === b && styles.bloodTextActive]}>
                  Nhóm {b}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Section: Tiền sử & Dị ứng */}
        <View style={[styles.cardSection, shadows.soft]}>
          <Text style={styles.sectionTitle}>Tiền sử Bệnh & Dị ứng thuốc</Text>

          <InputField
            label="Bệnh nền / Tiền sử bệnh án"
            placeholder="VD: Tăng huyết áp nhẹ, viêm dạ dày..."
            value={underlyingConditions}
            onChangeText={setUnderlyingConditions}
          />

          <InputField
            label="Dị ứng thuốc & Thực phẩm"
            placeholder="VD: Dị ứng Penicillin, tôm cua..."
            value={allergies}
            onChangeText={setAllergies}
          />
        </View>

        <Button
          title="Lưu thay đổi hồ sơ"
          onPress={handleUpdateProfile}
          loading={loading}
          style={styles.saveBtn}
        />

        {/* Section: Tài khoản & Bảo mật */}
        <View style={[styles.cardSection, shadows.soft, { marginTop: spacing.md }]}>
          <Text style={styles.sectionTitle}>Tài khoản & Bảo mật</Text>

          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => setShowPasswordModal(true)}
          >
            <Text style={styles.actionRowText}>🔑 Đổi mật khẩu đăng nhập</Text>
            <Text style={styles.actionRowChevron}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionRow, { borderBottomWidth: 0 }]}
            onPress={handleLogout}
          >
            <Text style={[styles.actionRowText, { color: colors.error }]}>🚪 Đăng xuất</Text>
            <Text style={[styles.actionRowChevron, { color: colors.error }]}>›</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <ChangePasswordModal
        visible={showPasswordModal}
        onClose={() => setShowPasswordModal(false)}
      />

      {/* In-app Logout Confirmation Modal */}
      <Modal visible={showLogoutModal} animationType="fade" transparent onRequestClose={() => setShowLogoutModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.logoutModalCard, shadows.medium]}>
            <Text style={styles.logoutIcon}>🚪</Text>
            <Text style={styles.logoutTitle}>Đăng xuất tài khoản</Text>
            <Text style={styles.logoutSub}>
              Bạn có chắc chắn muốn đăng xuất khỏi tài khoản này không?
            </Text>
            <View style={styles.logoutActions}>
              <Button
                title="Hủy"
                variant="outline"
                onPress={() => setShowLogoutModal(false)}
                style={{ flex: 1, marginRight: spacing.xs }}
              />
              <Button
                title="Đăng xuất"
                onPress={confirmLogout}
                style={{ flex: 1, marginLeft: spacing.xs, backgroundColor: colors.error }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    backgroundColor: colors.surface,
    paddingTop: spacing.md + 8,
    paddingBottom: spacing.sm + 4,
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  headerSub: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  scrollContent: {
    padding: spacing.md,
    paddingBottom: spacing.xl * 2,
  },
  avatarSection: {
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  avatarCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginBottom: spacing.xs,
  },
  avatarText: {
    ...typography.h1,
    color: colors.textInverted,
  },
  cameraBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: colors.surface,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.border,
  },
  cameraIcon: {
    fontSize: 12,
  },
  userName: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  userEmail: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  bmiBadge: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: borderRadius.full,
    marginTop: spacing.xs,
    borderWidth: 1,
    borderColor: colors.primary + '30',
  },
  bmiBadgeText: {
    ...typography.caption,
    color: colors.primaryDark,
    fontWeight: '700',
  },
  cardSection: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.primaryDark,
    marginBottom: spacing.sm,
  },
  fieldLabel: {
    ...typography.bodyBold,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  genderRow: {
    flexDirection: 'row',
    marginBottom: spacing.sm,
  },
  genderPill: {
    flex: 1,
    paddingVertical: spacing.xs + 4,
    alignItems: 'center',
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    marginHorizontal: 3,
  },
  genderPillActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  genderText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  genderTextActive: {
    color: colors.primaryDark,
    fontWeight: '700',
  },
  rowTwo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  halfCol: {
    width: '48%',
  },
  bloodRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  bloodPill: {
    flex: 1,
    paddingVertical: spacing.xs + 4,
    alignItems: 'center',
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    marginHorizontal: 2,
  },
  bloodPillActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  bloodText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  bloodTextActive: {
    color: colors.primaryDark,
    fontWeight: '700',
  },
  saveBtn: {
    marginTop: spacing.xs,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceSecondary,
  },
  actionRowText: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  actionRowChevron: {
    fontSize: 20,
    color: colors.textSecondary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.md,
  },
  logoutModalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    alignItems: 'center',
  },
  logoutIcon: {
    fontSize: 40,
    marginBottom: spacing.xs,
  },
  logoutTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
    textAlign: 'center',
  },
  logoutSub: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  logoutActions: {
    flexDirection: 'row',
    width: '100%',
  },
});
