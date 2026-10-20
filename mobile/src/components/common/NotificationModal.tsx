import React from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TouchableWithoutFeedback,
} from 'react-native';
import { useNotifications, NotificationCategory, AppNotification } from '../../context/NotificationContext';
import { navigate } from '../../navigation/RootNavigator';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';

export const NotificationModal: React.FC = () => {
  const {
    notifications,
    unreadCount,
    showModal,
    closeModal,
    activeCategory,
    setActiveCategory,
    markAsRead,
    markAllAsRead,
    completeReminderNotif,
    dismissNotification,
    snoozeAlarm,
  } = useNotifications();

  if (!showModal) return null;

  const filteredNotifications = notifications.filter((n) => {
    if (activeCategory === 'all') return true;
    return n.category === activeCategory;
  });

  const handleNotificationPress = (item: AppNotification) => {
    markAsRead(item.id);
    closeModal();

    if (item.type === 'vitals_warning') {
      navigate('VitalsTab');
    } else if (item.type === 'medical_exam' || item.category === 'medical') {
      navigate('RecordsTab');
    } else if (item.type === 'new_member' || item.type === 'group_info' || item.category === 'group') {
      navigate('ProfileTab');
    } else if (item.type === 'reminder_due' || item.category === 'reminders') {
      navigate('RemindersTab');
    } else {
      navigate('HomeTab');
    }
  };

  const getAvatarBgColor = (category: string) => {
    switch (category) {
      case 'medical':
        return '#0284C7';
      case 'group':
        return '#8B5CF6';
      case 'reminders':
        return '#10B981';
      default:
        return colors.primary;
    }
  };

  return (
    <Modal visible={showModal} transparent animationType="slide" onRequestClose={closeModal}>
      <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={closeModal}>
        <TouchableWithoutFeedback>
          <View style={styles.modalSheet}>
            {/* Header */}
            <View style={styles.modalHeader}>
              <View style={styles.titleRow}>
                <Text style={styles.modalTitle}>Thông báo</Text>
                {unreadCount > 0 ? (
                  <View style={styles.unreadBadge}>
                    <Text style={styles.unreadBadgeText}>{unreadCount} chưa đọc</Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.headerRightActions}>
                {unreadCount > 0 ? (
                  <TouchableOpacity onPress={markAllAsRead} style={styles.markAllBtn}>
                    <Text style={styles.markAllText}>Đánh dấu đã đọc</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity onPress={closeModal} style={styles.closeBtn}>
                  <Text style={styles.closeText}>✕</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Filter Tabs */}
            <View style={styles.filterBar}>
              {[
                { key: 'all' as NotificationCategory, label: 'Tất cả' },
                { key: 'reminders' as NotificationCategory, label: 'Lịch nhắc' },
                { key: 'medical' as NotificationCategory, label: 'Lịch khám' },
                { key: 'group' as NotificationCategory, label: 'Nhóm' },
              ].map((tab) => (
                <TouchableOpacity
                  key={tab.key}
                  style={[styles.filterChip, activeCategory === tab.key && styles.filterChipActive]}
                  onPress={() => setActiveCategory(tab.key)}
                >
                  <Text style={[styles.filterChipText, activeCategory === tab.key && styles.filterChipTextActive]}>
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* List Content */}
            <ScrollView style={styles.scrollBody} contentContainerStyle={styles.scrollContent}>
              {filteredNotifications.length === 0 ? (
                <View style={styles.emptyContainer}>
                  <Text style={styles.emptyTitle}>Không có thông báo nào</Text>
                  <Text style={styles.emptySub}>Các lịch nhắc chưa xác nhận, lịch khám và thông báo mới sẽ xuất hiện ở đây.</Text>
                </View>
              ) : (
                filteredNotifications.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    style={[styles.notifCard, !item.isRead && styles.notifCardUnread]}
                    onPress={() => handleNotificationPress(item)}
                    activeOpacity={0.8}
                  >
                    {!item.isRead ? <View style={styles.unreadDot} /> : null}

                    {/* Avatar Circle ở góc trái */}
                    <View style={[styles.avatarCircle, { backgroundColor: getAvatarBgColor(item.category) }]}>
                      <Text style={styles.avatarInitial}>
                        {item.memberName ? item.memberName.trim().charAt(0).toUpperCase() : 'G'}
                      </Text>
                    </View>

                    <View style={styles.notifMainContent}>
                      <View style={styles.notifTopRow}>
                        <Text style={[styles.notifTitle, !item.isRead && styles.notifTitleBold]} numberOfLines={1}>
                          {item.title}
                        </Text>
                        <Text style={styles.timeLabel}>{item.timeLabel}</Text>
                      </View>

                      <Text style={styles.notifDesc} numberOfLines={2}>
                        {item.description}
                      </Text>

                      <View style={styles.notifActionsRow}>
                        {item.type === 'reminder_due' && item.data?.reminderId ? (
                          <>
                            <TouchableOpacity
                              style={styles.completeNotifBtn}
                              onPress={() => {
                                completeReminderNotif(item.id, item.data.reminderId, item.data.scheduledTime, 'completed');
                              }}
                            >
                              <Text style={styles.completeNotifBtnText}>✓ Hoàn thành</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                              style={[styles.completeNotifBtn, { backgroundColor: '#F59E0B' }]}
                              onPress={() => {
                                closeModal();
                                snoozeAlarm({
                                  id: item.id,
                                  reminderId: item.data.reminderId,
                                  title: item.title,
                                  time: item.data.scheduledTime || '08:00',
                                  type: 'medication',
                                  dosage: item.description,
                                  memberName: item.memberName,
                                });
                              }}
                            >
                              <Text style={styles.completeNotifBtnText}>⏰ Nhắc lại sau 5 phút</Text>
                            </TouchableOpacity>
                          </>
                        ) : null}

                        <TouchableOpacity
                          style={styles.dismissNotifBtn}
                          onPress={() => {
                            if (item.type === 'reminder_due' && item.data?.reminderId) {
                              completeReminderNotif(item.id, item.data.reminderId, item.data.scheduledTime, 'skipped');
                              return;
                            }
                            dismissNotification(item.id);
                          }}
                        >
                          <Text style={styles.dismissNotifBtnText}>✕ Bỏ qua</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '85%',
    minHeight: 400,
    overflow: 'hidden',
    ...shadows.medium,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  modalTitle: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  unreadBadge: {
    backgroundColor: colors.statusDanger,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: borderRadius.full,
    marginLeft: spacing.xs,
  },
  unreadBadgeText: {
    color: colors.textInverted,
    fontSize: 11,
    fontWeight: '700',
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  markAllBtn: {
    marginRight: spacing.sm,
  },
  markAllText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },
  closeBtn: {
    padding: spacing.xs,
  },
  closeText: {
    fontSize: 18,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  filterBar: {
    flexDirection: 'row',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 4,
    backgroundColor: colors.surfaceSecondary,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  filterChip: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.full,
    marginRight: spacing.xs,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterChipActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  filterChipText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  filterChipTextActive: {
    color: colors.primaryDark,
    fontWeight: '700',
  },
  scrollBody: {
    flex: 1,
  },
  scrollContent: {
    padding: spacing.md,
  },
  emptyContainer: {
    padding: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  emptySub: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  notifCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    marginBottom: spacing.xs + 2,
    borderWidth: 1,
    borderColor: colors.border,
    position: 'relative',
    ...shadows.soft,
  },
  notifCardUnread: {
    backgroundColor: colors.primaryLight + '30',
    borderColor: colors.primary + '40',
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
    position: 'absolute',
    top: 12,
    left: 8,
  },
  avatarCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  avatarInitial: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
  notifMainContent: {
    flex: 1,
  },
  notifTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  notifTitle: {
    ...typography.bodyRegular,
    color: colors.textPrimary,
    flex: 1,
    marginRight: spacing.xs,
  },
  notifTitleBold: {
    ...typography.bodyBold,
    color: colors.primaryDark,
  },
  timeLabel: {
    ...typography.caption,
    color: colors.textMuted,
    fontSize: 11,
  },
  notifDesc: {
    ...typography.caption,
    color: colors.textSecondary,
    lineHeight: 18,
  },
  notifActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: spacing.xs + 2,
  },
  completeNotifBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: borderRadius.md,
    marginRight: spacing.xs,
  },
  completeNotifBtnText: {
    color: colors.textInverted,
    fontSize: 11,
    fontWeight: '700',
  },
  dismissNotifBtn: {
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dismissNotifBtnText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
});
