import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
} from 'react-native';
import { useFamily } from '../../context/FamilyContext';
import { remindersService } from '../../api/reminders.service';
import { ReminderType, FrequencyType } from '../../types';
import { Button } from '../../components/common/Button';
import { InputField } from '../../components/common/InputField';
import { colors, typography, spacing, borderRadius } from '../../theme';

interface AddReminderModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const AddReminderModal: React.FC<AddReminderModalProps> = ({
  visible,
  onClose,
  onSuccess,
}) => {
  const { activeMember } = useFamily();
  const [reminderType, setReminderType] = useState<ReminderType>('medication');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [frequencyType, setFrequencyType] = useState<FrequencyType>('daily');
  const [time1, setTime1] = useState('08:00');
  const [time2, setTime2] = useState('20:00');
  const [useTwoTimes, setUseTwoTimes] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!activeMember?.memberId) {
      Alert.alert('Lỗi', 'Vui lòng chọn thành viên.');
      return;
    }
    if (!title.trim()) {
      Alert.alert('Lỗi', 'Vui lòng nhập tiêu đề nhắc nhở.');
      return;
    }

    const reminderTimes: string[] = [`${time1}:00`];
    if (useTwoTimes && time2) {
      reminderTimes.push(`${time2}:00`);
    }

    setLoading(true);
    try {
      await remindersService.createReminder({
        familyMemberId: activeMember.memberId,
        reminderType,
        title: title.trim(),
        notes: notes.trim() || undefined,
        frequencyType,
        reminderTimes,
      });

      Alert.alert('Thành công', 'Đã tạo lịch nhắc nhở y tế!');
      setTitle('');
      setNotes('');
      onSuccess();
      onClose();
    } catch (e: any) {
      Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể tạo nhắc nhở.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Tạo Lịch Nhắc Y tế</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.targetMemberText}>
            Nhắc nhở cho: <Text style={styles.memberNameBold}>{activeMember?.displayName || 'Thành viên'}</Text>
          </Text>

          <ScrollView style={styles.content}>
            <Text style={styles.label}>Loại nhắc nhở *</Text>
            <View style={styles.pillsRow}>
              <TouchableOpacity
                style={[styles.pill, reminderType === 'medication' && styles.pillActive]}
                onPress={() => setReminderType('medication')}
              >
                <Text style={[styles.pillText, reminderType === 'medication' && styles.pillTextActive]}>💊 Uống thuốc</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.pill, reminderType === 'appointment' && styles.pillActive]}
                onPress={() => setReminderType('appointment')}
              >
                <Text style={[styles.pillText, reminderType === 'appointment' && styles.pillTextActive]}>🏥 Tái khám</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.pill, reminderType === 'lab_test' && styles.pillActive]}
                onPress={() => setReminderType('lab_test')}
              >
                <Text style={[styles.pillText, reminderType === 'lab_test' && styles.pillTextActive]}>🧪 Xét nghiệm</Text>
              </TouchableOpacity>
            </View>

            <InputField
              label="Tiêu đề nhắc nhở *"
              placeholder="VD: Uống thuốc Amlodipine 5mg"
              value={title}
              onChangeText={setTitle}
            />

            <InputField
              label="Ghi chú liều dùng"
              placeholder="VD: Uống 1 viên sau khi ăn sáng"
              value={notes}
              onChangeText={setNotes}
            />

            <Text style={styles.label}>Tần suất *</Text>
            <View style={styles.pillsRow}>
              <TouchableOpacity
                style={[styles.pill, frequencyType === 'daily' && styles.pillActive]}
                onPress={() => setFrequencyType('daily')}
              >
                <Text style={[styles.pillText, frequencyType === 'daily' && styles.pillTextActive]}>Hằng ngày</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.pill, frequencyType === 'weekly' && styles.pillActive]}
                onPress={() => setFrequencyType('weekly')}
              >
                <Text style={[styles.pillText, frequencyType === 'weekly' && styles.pillTextActive]}>Hằng tuần</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>Khung giờ nhắc nhở (HH:MM) *</Text>
            <View style={styles.timeRow}>
              <InputField
                label="Giờ nhắc 1"
                placeholder="08:00"
                value={time1}
                onChangeText={setTime1}
                containerStyle={styles.halfInput}
              />
              {useTwoTimes ? (
                <InputField
                  label="Giờ nhắc 2"
                  placeholder="20:00"
                  value={time2}
                  onChangeText={setTime2}
                  containerStyle={styles.halfInput}
                />
              ) : (
                <TouchableOpacity
                  style={styles.addTimeBtn}
                  onPress={() => setUseTwoTimes(true)}
                >
                  <Text style={styles.addTimeText}>+ Thêm khung giờ thứ 2</Text>
                </TouchableOpacity>
              )}
            </View>

            <Button
              title="Lưu Lịch Nhắc"
              onPress={handleSubmit}
              loading={loading}
              style={styles.submitBtn}
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
  },
  container: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    maxHeight: '90%',
    padding: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  closeBtn: {
    padding: spacing.xs,
  },
  closeText: {
    fontSize: 20,
    color: colors.textSecondary,
  },
  targetMemberText: {
    ...typography.bodyRegular,
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },
  memberNameBold: {
    ...typography.bodyBold,
    color: colors.primary,
  },
  content: {
    maxHeight: 480,
  },
  label: {
    ...typography.bodyBold,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: spacing.md,
  },
  pill: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: colors.border,
    marginRight: spacing.xs,
    marginBottom: spacing.xs,
    backgroundColor: colors.surfaceSecondary,
  },
  pillActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  pillText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  pillTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  halfInput: {
    width: '48%',
  },
  addTimeBtn: {
    width: '48%',
    height: 48,
    borderWidth: 1,
    borderColor: colors.primary,
    borderStyle: 'dashed',
    borderRadius: borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs + 4,
  },
  addTimeText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },
  submitBtn: {
    marginTop: spacing.md,
    marginBottom: spacing.xl,
  },
});
