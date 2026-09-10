import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Header } from '../../components/common/Header';
import { LoadingState, EmptyState } from '../../components/common/LoadingState';
import { Button } from '../../components/common/Button';
import { AddReminderModal } from './AddReminderModal';
import { FamilyModal } from '../family/FamilyModal';
import { useFamily } from '../../context/FamilyContext';
import { remindersService } from '../../api/reminders.service';
import { Reminder } from '../../types';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';

export const RemindersScreen: React.FC = () => {
  const { activeMember } = useFamily();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showFamilyModal, setShowFamilyModal] = useState(false);

  const fetchReminders = useCallback(async () => {
    if (!activeMember?.memberId) return;
    setLoading(true);
    try {
      const data = await remindersService.getMemberReminders(activeMember.memberId);
      setReminders(data);
    } catch (e) {
      console.warn('Lỗi lấy danh sách nhắc nhở:', e);
    } finally {
      setLoading(false);
    }
  }, [activeMember]);

  useEffect(() => {
    fetchReminders();
  }, [fetchReminders]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchReminders();
    setRefreshing(false);
  };

  const handleCheckIn = async (reminderId: string, scheduledTime: string, status: 'completed' | 'skipped') => {
    try {
      await remindersService.logReminderAction(reminderId, scheduledTime, status);
      Alert.alert('Thành công', status === 'completed' ? 'Đã xác nhận hoàn thành!' : 'Đã ghi nhận bỏ qua.');
      fetchReminders();
    } catch (e: any) {
      Alert.alert('Lỗi', 'Không thể ghi nhận trạng thái nhắc nhở.');
    }
  };

  const renderReminderCard = ({ item }: { item: Reminder }) => {
    const times = item.reminder_times || [];
    const recentLogs = item.recent_logs || [];
    const lastLog = recentLogs.length > 0 ? recentLogs[0] : null;

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.titleRow}>
            <Text style={styles.typeIcon}>
              {item.reminder_type === 'medication' ? '💊' : item.reminder_type === 'appointment' ? '🏥' : '🧪'}
            </Text>
            <Text style={styles.title}>{item.title}</Text>
          </View>
          <Text style={styles.freqBadge}>{item.frequency_type === 'daily' ? 'Hằng ngày' : 'Hằng tuần'}</Text>
        </View>

        {item.notes ? <Text style={styles.notesText}>Liều dùng: {item.notes}</Text> : null}

        <View style={styles.timesContainer}>
          <Text style={styles.timesLabel}>Khung giờ nhắc:</Text>
          <View style={styles.timesRow}>
            {times.map((t, idx) => (
              <View key={idx} style={styles.timeTag}>
                <Text style={styles.timeTagText}>⏰ {t.substring(0, 5)}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Trạng thái Check-in */}
        <View style={styles.actionRow}>
          {lastLog?.status === 'completed' ? (
            <View style={styles.completedBadge}>
              <Text style={styles.completedText}>✓ Đã hoàn thành ({new Date(lastLog.action_time).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })})</Text>
            </View>
          ) : lastLog?.status === 'skipped' ? (
            <View style={styles.skippedBadge}>
              <Text style={styles.skippedText}>✕ Đã bỏ qua</Text>
            </View>
          ) : (
            <View style={styles.btnGroup}>
              <Button
                title="✓ Đã uống/hoàn thành"
                size="sm"
                onPress={() => handleCheckIn(item.id, times[0] || '08:00:00', 'completed')}
                style={styles.checkInBtn}
              />
              <Button
                title="Bỏ qua"
                size="sm"
                variant="outline"
                onPress={() => handleCheckIn(item.id, times[0] || '08:00:00', 'skipped')}
                style={styles.skipBtn}
              />
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <Header
        title="Lịch Nhắc Y tế"
        subtitle="Quản lý lịch uống thuốc & khám bệnh"
        showMemberSelector
        onMemberSelectorPress={() => setShowFamilyModal(true)}
        rightAction={
          <TouchableOpacity style={styles.addIconBtn} onPress={() => setShowAddModal(true)}>
            <Text style={styles.addIconText}>+</Text>
          </TouchableOpacity>
        }
      />

      <View style={styles.body}>
        {loading && !refreshing ? (
          <LoadingState message="Đang tải danh sách lịch nhắc..." />
        ) : reminders.length === 0 ? (
          <EmptyState
            title="Chưa có lịch nhắc nhở"
            description="Tạo lịch nhắc uống thuốc hoặc khám bệnh định kỳ để không bỏ lỡ."
            actionTitle="+ Tạo lịch nhắc mới"
            onAction={() => setShowAddModal(true)}
          />
        ) : (
          <FlatList
            data={reminders}
            keyExtractor={(item) => item.id}
            renderItem={renderReminderCard}
            contentContainerStyle={styles.listContent}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
          />
        )}
      </View>

      <AddReminderModal
        visible={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSuccess={() => fetchReminders()}
      />
      <FamilyModal visible={showFamilyModal} onClose={() => setShowFamilyModal(false)} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  body: {
    flex: 1,
    paddingHorizontal: spacing.md,
  },
  addIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addIconText: {
    color: colors.textInverted,
    fontSize: 22,
    fontWeight: '600',
    lineHeight: 24,
  },
  listContent: {
    paddingVertical: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.soft,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  typeIcon: {
    fontSize: 20,
    marginRight: spacing.xs,
  },
  title: {
    ...typography.h3,
    color: colors.textPrimary,
    flex: 1,
  },
  freqBadge: {
    ...typography.caption,
    backgroundColor: colors.secondaryLight,
    color: colors.secondary,
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 2,
    borderRadius: borderRadius.sm,
    fontWeight: '600',
  },
  notesText: {
    ...typography.bodyRegular,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  timesContainer: {
    marginBottom: spacing.md,
  },
  timesLabel: {
    ...typography.caption,
    color: colors.textMuted,
    marginBottom: spacing.xs,
  },
  timesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  timeTag: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: borderRadius.md,
    marginRight: spacing.xs,
  },
  timeTagText: {
    ...typography.caption,
    color: colors.primaryDark,
    fontWeight: '700',
  },
  actionRow: {
    borderTopWidth: 1,
    borderTopColor: colors.surfaceSecondary,
    paddingTop: spacing.sm,
  },
  btnGroup: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  checkInBtn: {
    flex: 1,
    marginRight: spacing.xs,
  },
  skipBtn: {
    width: 90,
  },
  completedBadge: {
    backgroundColor: colors.statusNormalBg,
    padding: spacing.sm,
    borderRadius: borderRadius.md,
    alignItems: 'center',
  },
  completedText: {
    ...typography.bodyBold,
    color: colors.statusNormal,
  },
  skippedBadge: {
    backgroundColor: colors.surfaceSecondary,
    padding: spacing.sm,
    borderRadius: borderRadius.md,
    alignItems: 'center',
  },
  skippedText: {
    ...typography.bodyBold,
    color: colors.textMuted,
  },
});
