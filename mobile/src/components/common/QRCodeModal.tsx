import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
} from 'react-native';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import { Button } from './Button';

interface QRCodeModalProps {
  visible: boolean;
  onClose: () => void;
  mode: 'show' | 'scan';
  inviteCode?: string;
  familyName?: string;
  onJoinCode?: (code: string) => Promise<void>;
}

export const QRCodeModal: React.FC<QRCodeModalProps> = ({
  visible,
  onClose,
  mode = 'show',
  inviteCode = '',
  familyName = '',
  onJoinCode,
}) => {
  const [scannedCode, setScannedCode] = useState('');
  const [loading, setLoading] = useState(false);

  const handleJoin = async () => {
    if (!scannedCode.trim()) {
      Alert.alert('Thông báo', 'Vui lòng nhập hoặc quét mã mời 8 ký tự');
      return;
    }
    if (!onJoinCode) return;

    setLoading(true);
    try {
      await onJoinCode(scannedCode.trim().toUpperCase());
      setScannedCode('');
      onClose();
    } catch (err: any) {
      Alert.alert('Không thể tham gia', err?.response?.data?.message || err.message || 'Mã mời không đúng hoặc gia đình không tồn tại');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.container}>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Text style={styles.closeText}>✕</Text>
          </TouchableOpacity>

          {mode === 'show' ? (
            <View style={styles.content}>
              <Text style={styles.title}>Mã QR Gia Đình</Text>
              <Text style={styles.subtitle}>{familyName || 'Gia đình của tôi'}</Text>

              {/* Graphical QR Code Placeholder / Grid Visualization */}
              <View style={[styles.qrBox, shadows.soft]}>
                <View style={styles.qrGrid}>
                  <View style={[styles.qrCorner, { top: 12, left: 12 }]} />
                  <View style={[styles.qrCorner, { top: 12, right: 12 }]} />
                  <View style={[styles.qrCorner, { bottom: 12, left: 12 }]} />
                  <Text style={styles.qrCodeText}>{inviteCode || 'ABC12345'}</Text>
                </View>
              </View>

              <Text style={styles.codeLabel}>Mã mời 8 ký tự:</Text>
              <Text style={styles.codeValue}>{inviteCode || 'N/A'}</Text>
              <Text style={styles.hint}>Đưa mã này cho thành viên gia đình để họ quét hoặc nhập mã gia nhập nhóm.</Text>
            </View>
          ) : (
            <View style={styles.content}>
              <Text style={styles.title}>Quét Mã / Nhập Mã</Text>
              <Text style={styles.subtitle}>Gia nhập nhóm gia đình mới</Text>

              <View style={styles.scanBox}>
                <Text style={styles.scanIcon}>📷</Text>
                <Text style={styles.scanText}>Đặt mã QR vào khung hình bên dưới</Text>
              </View>

              <View style={styles.inputContainer}>
                <Text style={styles.inputLabel}>Hoặc nhập mã trực tiếp:</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Ví dụ: ABC12345"
                  value={scannedCode}
                  onChangeText={setScannedCode}
                  autoCapitalize="characters"
                  maxLength={10}
                />
              </View>

              <Button
                title="Gia nhập ngay"
                onPress={handleJoin}
                loading={loading}
                style={{ width: '100%', marginTop: spacing.md }}
              />
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.md,
  },
  container: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    alignItems: 'center',
  },
  closeBtn: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    padding: spacing.xs,
    zIndex: 10,
  },
  closeText: {
    fontSize: 20,
    color: colors.textSecondary,
  },
  content: {
    width: '100%',
    alignItems: 'center',
  },
  title: {
    ...typography.h3,
    color: colors.primary,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },
  qrBox: {
    width: 180,
    height: 180,
    backgroundColor: '#fff',
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.primary,
    marginBottom: spacing.md,
  },
  qrGrid: {
    width: 160,
    height: 160,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  qrCorner: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderWidth: 3,
    borderColor: colors.primaryDark,
  },
  qrCodeText: {
    ...typography.h3,
    color: colors.primary,
    letterSpacing: 2,
  },
  codeLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  codeValue: {
    ...typography.h2,
    color: colors.secondary,
    letterSpacing: 3,
    marginVertical: spacing.xs,
  },
  hint: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  scanBox: {
    width: '100%',
    height: 140,
    backgroundColor: '#0f172a',
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  scanIcon: {
    fontSize: 36,
    marginBottom: spacing.xs,
  },
  scanText: {
    ...typography.caption,
    color: '#94a3b8',
  },
  inputContainer: {
    width: '100%',
  },
  inputLabel: {
    ...typography.caption,
    color: colors.textPrimary,
    marginBottom: 4,
  },
  input: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
    letterSpacing: 2,
  },
});
