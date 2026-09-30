import React from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TouchableWithoutFeedback,
} from 'react-native';
import { colors, spacing, borderRadius } from '../../theme';
import { useSeniorMode } from '../../context/SeniorModeContext';

export interface ActionMenuItem {
  label: string;
  icon?: string;
  style?: 'default' | 'destructive' | 'primary';
  onPress: () => void;
}

export interface ActionMenuModalProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  actions: ActionMenuItem[];
}

export const ActionMenuModal: React.FC<ActionMenuModalProps> = ({
  visible,
  onClose,
  title = 'Tùy chọn thao tác',
  subtitle,
  actions,
}) => {
  const { scaleFont } = useSeniorMode();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity
        style={styles.backdrop}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableWithoutFeedback>
          <View style={styles.modalCard}>
            <View style={styles.header}>
              <Text style={[styles.title, { fontSize: scaleFont(16) }]}>{title}</Text>
              {subtitle ? (
                <Text style={[styles.subtitle, { fontSize: scaleFont(13) }]}>{subtitle}</Text>
              ) : null}
            </View>

            <View style={styles.actionList}>
              {actions.map((action, index) => {
                const isDestructive = action.style === 'destructive';
                const isPrimary = action.style === 'primary';

                return (
                  <TouchableOpacity
                    key={index}
                    style={[
                      styles.actionBtn,
                      isPrimary && styles.actionBtnPrimary,
                      isDestructive && styles.actionBtnDestructive,
                    ]}
                    onPress={() => {
                      onClose();
                      action.onPress();
                    }}
                  >
                    {action.icon ? (
                      <Text style={styles.actionIcon}>{action.icon}</Text>
                    ) : null}
                    <Text
                      style={[
                        styles.actionText,
                        { fontSize: scaleFont(15) },
                        isPrimary && styles.actionTextPrimary,
                        isDestructive && styles.actionTextDestructive,
                      ]}
                    >
                      {action.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
              <Text style={[styles.cancelText, { fontSize: scaleFont(15) }]}>Đóng</Text>
            </TouchableOpacity>
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: spacing.lg,
    paddingBottom: spacing.xl,
  },
  header: {
    alignItems: 'center',
    marginBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingBottom: spacing.sm,
  },
  title: {
    fontWeight: '700',
    color: '#0F172A',
  },
  subtitle: {
    color: '#64748B',
    marginTop: 4,
  },
  actionList: {
    gap: spacing.xs,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: '#F8FAFC',
  },
  actionBtnPrimary: {
    backgroundColor: '#ECFDF5',
  },
  actionBtnDestructive: {
    backgroundColor: '#FEF2F2',
  },
  actionIcon: {
    fontSize: 18,
    marginRight: spacing.sm,
  },
  actionText: {
    fontWeight: '600',
    color: '#1E293B',
  },
  actionTextPrimary: {
    color: colors.primary,
  },
  actionTextDestructive: {
    color: '#EF4444',
  },
  cancelBtn: {
    marginTop: spacing.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    borderRadius: borderRadius.md,
    backgroundColor: '#F1F5F9',
  },
  cancelText: {
    fontWeight: '600',
    color: '#64748B',
  },
});
