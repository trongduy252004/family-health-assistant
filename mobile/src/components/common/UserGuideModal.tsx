import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TouchableWithoutFeedback,
  ScrollView,
} from 'react-native';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import { useSeniorMode } from '../../context/SeniorModeContext';
import { GUIDE_SECTIONS } from '../../data/userGuideData';

import { AppIcon } from './AppIcon';
interface UserGuideModalProps {
  visible: boolean;
  onClose: () => void;
}

export const UserGuideModal: React.FC<UserGuideModalProps> = ({ visible, onClose }) => {
  const { scaleFont } = useSeniorMode();
  const [selectedSectionId, setSelectedSectionId] = useState<string>('all');

  const filteredSections =
    selectedSectionId === 'all'
      ? GUIDE_SECTIONS
      : GUIDE_SECTIONS.filter((s) => s.id === selectedSectionId);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableWithoutFeedback>
          <View style={styles.sheet}>
            {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <View style={styles.helpIconCircle}>
                <Text style={styles.helpIconText}>?</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { fontSize: scaleFont(18) }]}>
                  Hướng dẫn sử dụng ứng dụng
                </Text>
                <Text style={[styles.subtitle, { fontSize: scaleFont(12) }]}>
                  Cẩm nang toàn bộ chức năng & cách dùng Family Health 4.0
                </Text>
              </View>
              <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
                <AppIcon name="close" style={[styles.closeBtnText, { fontSize: scaleFont(18) }]} standalone />
              </TouchableOpacity>
            </View>

            {/* Quick Category Filter Pills */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}
            >
              <TouchableOpacity
                style={[
                  styles.filterPill,
                  selectedSectionId === 'all' && styles.filterPillActive,
                ]}
                onPress={() => setSelectedSectionId('all')}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    { fontSize: scaleFont(12) },
                    selectedSectionId === 'all' && styles.filterPillTextActive,
                  ]}
                >
                  <AppIcon name="bookshelf" /> Tất cả (7 phần)
                </Text>
              </TouchableOpacity>
              {GUIDE_SECTIONS.map((sec) => {
                const isSelected = selectedSectionId === sec.id;
                return (
                  <TouchableOpacity
                    key={sec.id}
                    style={[
                      styles.filterPill,
                      isSelected && { backgroundColor: sec.color, borderColor: sec.color },
                    ]}
                    onPress={() => setSelectedSectionId(sec.id)}
                  >
                    <Text
                      style={[
                        styles.filterPillText,
                        { fontSize: scaleFont(12) },
                        isSelected && styles.filterPillTextActive,
                      ]}
                    >
                      {sec.icon} {sec.badge}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {/* Body Content */}
          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Quick Overview Banner */}
            <View style={styles.introBanner}>
              <Text style={[styles.introTitle, { fontSize: scaleFont(14) }]}>
                <AppIcon name="lightbulb-on-outline" /> Quy tắc vàng khi sử dụng:
              </Text>
              <Text style={[styles.introText, { fontSize: scaleFont(12.5) }]}>
                Ứng dụng quản lý cho cả gia đình 3 thế hệ. Trước khi nhập chỉ số, thêm bệnh án hay đặt lịch nhắc, bạn hãy nhìn lên <Text style={{ fontWeight: '700', color: colors.primary }}>Thanh chọn thành viên</Text> ở đầu màn hình để chắc chắn đang chọn đúng người thân cần thao tác nhé!
              </Text>
            </View>

            {filteredSections.map((section) => (
              <View key={section.id} style={[styles.sectionCard, shadows.soft]}>
                <View style={[styles.sectionHeader, { backgroundColor: section.bgColor }]}>
                  <View style={[styles.sectionIconBox, { backgroundColor: section.color }]}>
                    <Text style={styles.sectionIcon}>{section.icon}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.badgeRow}>
                      <View style={[styles.badgePill, { backgroundColor: section.color }]}>
                        <Text style={styles.badgeText}>{section.badge}</Text>
                      </View>
                    </View>
                    <Text style={[styles.sectionTitle, { fontSize: scaleFont(15), color: section.color }]}>
                      {section.title}
                    </Text>
                    <Text style={[styles.sectionSummary, { fontSize: scaleFont(12) }]}>
                      {section.summary}
                    </Text>
                  </View>
                </View>

                <View style={styles.stepsContainer}>
                  {section.steps.map((step, idx) => (
                    <View key={idx} style={styles.stepItem}>
                      <View style={[styles.stepNumberCircle, { borderColor: section.color }]}>
                        <Text style={[styles.stepNumberText, { color: section.color, fontSize: scaleFont(11) }]}>
                          {idx + 1}
                        </Text>
                      </View>
                      <View style={styles.stepTextBox}>
                        <Text style={[styles.stepTitle, { fontSize: scaleFont(13.5) }]}>
                          {step.title}
                        </Text>
                        <Text style={[styles.stepDesc, { fontSize: scaleFont(12.5) }]}>
                          {step.desc}
                        </Text>
                      </View>
                    </View>
                  ))}

                  {section.tips ? (
                    <View style={styles.tipBox}>
                      <Text style={[styles.tipText, { fontSize: scaleFont(12) }]}>
                        <AppIcon name="star-four-points-outline" /> {section.tips}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
            ))}
          </ScrollView>

          {/* Footer */}
          <View style={styles.footer}>
            <TouchableOpacity style={styles.gotItBtn} onPress={onClose} activeOpacity={0.8}>
              <Text style={[styles.gotItBtnText, { fontSize: scaleFont(15) }]}>
                Đã hiểu cách sử dụng <AppIcon name="check" />
              </Text>
            </TouchableOpacity>
          </View>
        </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '92%',
    minHeight: '78%',
    overflow: 'hidden',
  },
  header: {
    backgroundColor: colors.surface,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  helpIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  helpIconText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
  },
  title: {
    ...typography.h3,
    color: colors.textPrimary,
    fontWeight: '800',
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: spacing.xs,
  },
  closeBtnText: {
    color: colors.textSecondary,
    fontWeight: '700',
  },
  filterRow: {
    paddingVertical: 4,
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    marginRight: 6,
  },
  filterPillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterPillText: {
    color: colors.textSecondary,
    fontWeight: '600',
  },
  filterPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    padding: spacing.md,
    paddingBottom: spacing.xl,
  },
  introBanner: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  introTitle: {
    fontWeight: '800',
    color: '#166534',
    marginBottom: 4,
  },
  introText: {
    color: '#15803D',
    lineHeight: 19,
  },
  sectionCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
    overflow: 'hidden',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
  },
  sectionIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm + 2,
  },
  sectionIcon: {
    fontSize: 22,
  },
  badgeRow: {
    flexDirection: 'row',
    marginBottom: 3,
  },
  badgePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  sectionTitle: {
    fontWeight: '800',
  },
  sectionSummary: {
    color: '#334155',
    marginTop: 2,
  },
  stepsContainer: {
    padding: spacing.md,
  },
  stepItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: spacing.sm + 4,
  },
  stepNumberCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
    marginTop: 2,
    backgroundColor: '#FFFFFF',
  },
  stepNumberText: {
    fontWeight: '800',
  },
  stepTextBox: {
    flex: 1,
  },
  stepTitle: {
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 2,
  },
  stepDesc: {
    color: colors.textSecondary,
    lineHeight: 19,
  },
  tipBox: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: borderRadius.md,
    padding: spacing.sm + 2,
    marginTop: 4,
  },
  tipText: {
    color: '#92400E',
    fontWeight: '600',
    lineHeight: 18,
  },
  footer: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  gotItBtn: {
    backgroundColor: colors.primary,
    borderRadius: borderRadius.lg,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gotItBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
});
