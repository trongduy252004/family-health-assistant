import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TouchableWithoutFeedback,
  TextInput,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { colors, spacing, borderRadius } from '../../theme';

interface BirthDateInputModalProps {
  visible: boolean;
  memberName: string;
  initialBirthDate?: string;
  onConfirm: (birthDate: string) => Promise<void>;
  onCancel: () => void;
}

const showAppAlert = (title: string, message: string) => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.alert(`${title}\n${message}`);
  } else {
    Alert.alert(title, message);
  }
};

/**
 * Modal xác nhận ngày sinh trước khi tạo hồ sơ tiêm chủng.
 * Nếu hồ sơ tài khoản hoặc hồ sơ phụ thuộc đã có ngày sinh, ngày đó được tự điền.
 */
export const BirthDateInputModal: React.FC<BirthDateInputModalProps> = ({
  visible,
  memberName,
  initialBirthDate,
  onConfirm,
  onCancel,
}) => {
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const [yearValue = '', monthValue = '', dayValue = ''] = (initialBirthDate || '').slice(0, 10).split('-');
    setDay(dayValue);
    setMonth(monthValue);
    setYear(yearValue);
  }, [visible, initialBirthDate]);

  const handleConfirm = async () => {
    const d = parseInt(day, 10);
    const m = parseInt(month, 10);
    const y = parseInt(year, 10);

    if (isNaN(d) || isNaN(m) || isNaN(y) || d < 1 || d > 31 || m < 1 || m > 12 || y < 1900 || y > new Date().getFullYear()) {
      showAppAlert('Ngày sinh không hợp lệ', 'Vui lòng kiểm tra lại ngày, tháng, năm sinh.');
      return;
    }

    const testDate = new Date(y, m - 1, d);
    if (testDate.getFullYear() !== y || testDate.getMonth() !== m - 1 || testDate.getDate() !== d) {
      showAppAlert('Ngày sinh không hợp lệ', 'Ngày tháng năm không tồn tại. Vui lòng kiểm tra lại.');
      return;
    }
    if (testDate > new Date()) {
      showAppAlert('Ngày sinh không hợp lệ', 'Ngày sinh không thể là ngày trong tương lai.');
      return;
    }

    const formattedDay = String(d).padStart(2, '0');
    const formattedMonth = String(m).padStart(2, '0');
    const birthDate = `${y}-${formattedMonth}-${formattedDay}`;

    setLoading(true);
    try {
      await onConfirm(birthDate);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setDay('');
    setMonth('');
    setYear('');
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}
      >
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onCancel}
        />
        <TouchableWithoutFeedback>
          <View style={styles.card}>
            {/* Header */}
          <View style={styles.iconWrap}>
            <Text style={styles.icon}>👶</Text>
          </View>
          <Text style={styles.title}>Tạo hồ sơ tiêm chủng</Text>
          <Text style={styles.subtitle}>
            {initialBirthDate
              ? `Ngày sinh của ${memberName} được lấy từ hồ sơ. Vui lòng xác nhận hoặc sửa lại nếu chưa đúng.`
              : `Lịch tiêm chủng của ${memberName} được tính theo ngày sinh. Vui lòng nhập chính xác để đảm bảo đúng phác đồ.`}
          </Text>

          {/* Date Input — 3 ô tách biệt để tránh lỗi nhập liệu */}
          <View style={styles.dateRow}>
            <View style={styles.dateField}>
              <Text style={styles.dateLabel}>Ngày</Text>
              <TextInput
                style={styles.dateInput}
                value={day}
                onChangeText={(v) => setDay(v.replace(/\D/g, '').slice(0, 2))}
                keyboardType="numeric"
                placeholder="DD"
                placeholderTextColor="#CBD5E1"
                maxLength={2}
              />
            </View>
            <Text style={styles.dateSep}>/</Text>
            <View style={styles.dateField}>
              <Text style={styles.dateLabel}>Tháng</Text>
              <TextInput
                style={styles.dateInput}
                value={month}
                onChangeText={(v) => setMonth(v.replace(/\D/g, '').slice(0, 2))}
                keyboardType="numeric"
                placeholder="MM"
                placeholderTextColor="#CBD5E1"
                maxLength={2}
              />
            </View>
            <Text style={styles.dateSep}>/</Text>
            <View style={[styles.dateField, styles.dateFieldYear]}>
              <Text style={styles.dateLabel}>Năm sinh</Text>
              <TextInput
                style={styles.dateInput}
                value={year}
                onChangeText={(v) => setYear(v.replace(/\D/g, '').slice(0, 4))}
                keyboardType="numeric"
                placeholder="YYYY"
                placeholderTextColor="#CBD5E1"
                maxLength={4}
              />
            </View>
          </View>

          {/* Preview */}
          {day && month && year && year.length === 4 && (
            <View style={styles.previewBox}>
              <Text style={styles.previewText}>
                📅 Ngày sinh: {day.padStart(2, '0')}/{month.padStart(2, '0')}/{year}
              </Text>
            </View>
          )}

          {/* Disclaimer */}
          <View style={styles.noteBox}>
            <Text style={styles.noteText}>
              ℹ️ Lịch dự kiến theo Thông tư 52/2025/TT-BYT. Nếu trẻ tiêm trễ, thiếu sổ hoặc có bệnh nền, hãy xin lịch bù từ cơ sở tiêm chủng.
            </Text>
          </View>

          {/* Actions */}
          <View style={styles.footer}>
            <TouchableOpacity style={styles.btnCancel} onPress={onCancel}>
              <Text style={styles.btnCancelText}>Để sau</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.btnConfirm, loading && styles.btnDisabled]}
              onPress={handleConfirm}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.btnConfirmText}>Xác nhận và tạo hồ sơ 💉</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    width: '100%',
    maxWidth: 400,
    shadowColor: '#0D9488',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 24,
    elevation: 12,
  },
  iconWrap: {
    alignItems: 'center',
    marginBottom: 12,
  },
  icon: {
    fontSize: 48,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 20,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 4,
    marginBottom: 16,
  },
  dateField: {
    alignItems: 'center',
    flex: 1,
  },
  dateFieldYear: {
    flex: 1.6,
  },
  dateLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    marginBottom: 4,
  },
  dateInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 2,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
    width: '100%',
  },
  dateSep: {
    fontSize: 22,
    fontWeight: '700',
    color: '#94A3B8',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  previewBox: {
    backgroundColor: '#F0FDF4',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    alignItems: 'center',
  },
  previewText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#15803D',
  },
  noteBox: {
    backgroundColor: '#EFF6FF',
    borderRadius: 10,
    padding: 10,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  noteText: {
    fontSize: 11,
    color: '#1D4ED8',
    lineHeight: 16,
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
  },
  btnCancel: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  btnCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748B',
  },
  btnConfirm: {
    flex: 2,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#0D9488',
    alignItems: 'center',
    shadowColor: '#0D9488',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  btnConfirmText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
