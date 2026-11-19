import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  Animated,
  TouchableWithoutFeedback,
} from 'react-native';
import { VitalSign } from '../../types';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';

interface AIAssistantBubbleProps {
  memberName: string;
  latestVital?: VitalSign | null;
  onNavigateToChat?: () => void;
  onRecordVital?: () => void;
}

interface HealthInsight {
  status: 'critical' | 'warning' | 'good' | 'info';
  badgeText: string;
  badgeColor: string;
  bgLight: string;
  borderColor: string;
  icon: string;
  headline: string;
  message: string;
  details: string[];
  recommendation: string;
}

export const AIAssistantBubble: React.FC<AIAssistantBubbleProps> = ({
  memberName,
  latestVital,
  onNavigateToChat,
  onRecordVital,
}) => {
  const [showDetailModal, setShowDetailModal] = useState(false);

  // Phân tích sức khỏe y khoa tự động dựa trên chỉ số mới nhất
  const insight: HealthInsight = useMemo(() => {
    if (!latestVital) {
      return {
        status: 'info',
        badgeText: 'Nhắc nhở y tế',
        badgeColor: '#3B82F6',
        bgLight: '#EFF6FF',
        borderColor: '#93C5FD',
        icon: '💡',
        headline: 'Chưa có dữ liệu sinh hiệu gần đây',
        message: `Hôm nay ${memberName} chưa đo sinh hiệu. Hãy ghi nhận ngay để AI theo dõi sức khỏe cho gia đình nhé!`,
        details: [
          'Việc đo huyết áp & nhịp tim đều đặn vào buổi sáng giúp phát hiện sớm các bệnh lý tim mạch.',
          'Hệ thống AI sẽ tự động phân tích đồ thị xu hướng ngay khi có số liệu mới.',
        ],
        recommendation: 'Bấm nút "Đo sinh hiệu" bên dưới để nhập chỉ số đầu tiên.',
      };
    }
    const systolic = latestVital.systolic_bp ?? latestVital.systolicBp;
    const diastolic = latestVital.diastolic_bp ?? latestVital.diastolicBp;
    const heart_rate = latestVital.heart_rate ?? latestVital.heartRate;
    const blood_sugar = latestVital.blood_glucose ?? latestVital.bloodGlucose;
    const temperature = latestVital.temperature;

    // 1. Kiểm tra huyết áp nguy cấp / tăng HA độ 2
    if ((systolic && systolic >= 140) || (diastolic && diastolic >= 90)) {
      const isCrisis = (systolic && systolic >= 180) || (diastolic && diastolic >= 120);
      return {
        status: 'critical',
        badgeText: isCrisis ? 'CƠN TĂNG HA NGUY CẤP' : 'CẢNH BÁO TĂNG HUYẾT ÁP',
        badgeColor: '#EF4444',
        bgLight: '#FEF2F2',
        borderColor: '#FCA5A5',
        icon: '🚨',
        headline: isCrisis ? 'Chỉ số huyết áp ở mức rất nguy hiểm!' : 'Huyết áp vượt ngưỡng an toàn',
        message: `Phát hiện huyết áp của ${memberName} là ${systolic}/${diastolic} mmHg. Đây là mức ${
          isCrisis ? 'Nguy cấp (Cần can thiệp y tế khẩn)' : 'Tăng huyết áp Độ 2 theo chuẩn WHO'
        }. Hãy nhắc người thân nghỉ ngơi ngay!`,
        details: [
          `Huyết áp tâm thu: ${systolic} mmHg (Ngưỡng an toàn < 120 mmHg)`,
          `Huyết áp tâm trương: ${diastolic} mmHg (Ngưỡng an toàn < 80 mmHg)`,
          'Nguy cơ tiềm ẩn: Đột quỵ, tai biến mạch máu não, đau thắt ngực do co thắt mạch vành.',
        ],
        recommendation:
          '1. Ngồi nghỉ ngơi tĩnh lặng 15-20 phút, không vận động mạnh.\n2. Uống thuốc hạ áp theo đúng đơn kê của bác sĩ điều trị.\n3. Nếu kèm triệu chứng chóng mặt, tê nửa người, hãy gọi cấp cứu 115 ngay lập tức.',
      };
    }

    // 2. Kiểm tra huyết áp tiền tăng HA / độ 1
    if ((systolic && systolic >= 130) || (diastolic && diastolic >= 80)) {
      return {
        status: 'warning',
        badgeText: 'TIỀN CAO HUYẾT ÁP',
        badgeColor: '#F59E0B',
        bgLight: '#FFFBEB',
        borderColor: '#FDE68A',
        icon: '⚠️',
        headline: 'Huyết áp đang ở mức cảnh báo nhẹ',
        message: `Huyết áp của ${memberName} (${systolic}/${diastolic} mmHg) hơi cao hơn mức tối ưu. Nên theo dõi sát và điều chỉnh chế độ ăn giảm muối.`,
        details: [
          `Huyết áp: ${systolic}/${diastolic} mmHg (Chuẩn WHO: Tăng huyết áp Độ 1)`,
          'Không nên lo lắng quá mức nhưng cần kiểm tra lại sau 2 - 4 tiếng.',
        ],
        recommendation:
          '1. Hạn chế thức ăn nhiều muối mặn, đồ chiên xào nhiều dầu mỡ.\n2. Uống đủ nước ấm, tránh dùng cà phê hoặc chất kích thích.\n3. Ghi nhận thêm 1 lần đo vào buổi chiều để AI vẽ biểu đồ theo dõi.',
      };
    }

    // 3. Kiểm tra sốt cao
    if (temperature && temperature >= 38.5) {
      return {
        status: 'critical',
        badgeText: 'CẢNH BÁO SỐT CAO',
        badgeColor: '#EF4444',
        bgLight: '#FEF2F2',
        borderColor: '#FCA5A5',
        icon: '🌡️',
        headline: 'Nhiệt độ cơ thể cao bất thường',
        message: `${memberName} đang sốt ${temperature}°C. Cần lau mát bằng khăn ấm và chuẩn bị thuốc hạ sốt.`,
        details: [
          `Nhiệt độ đo được: ${temperature}°C`,
          'Nguy cơ mất nước và co giật ở trẻ nhỏ hoặc kiệt sức ở người cao tuổi.',
        ],
        recommendation:
          '1. Uống nhiều nước hoặc dung dịch bù điện giải Oresol.\n2. Mặc đồ thoáng mát, chườm ấm nách và bẹn.\n3. Dùng thuốc Paracetamol theo cân nặng nếu sốt tiếp tục kéo dài.',
      };
    }

    // 4. Kiểm tra nhịp tim
    if (heart_rate && (heart_rate > 100 || heart_rate < 50)) {
      const isFast = heart_rate > 100;
      return {
        status: 'warning',
        badgeText: isFast ? 'NHỊP TIM NHANH' : 'NHỊP TIM CHẬM',
        badgeColor: '#F59E0B',
        bgLight: '#FFFBEB',
        borderColor: '#FDE68A',
        icon: '💓',
        headline: isFast ? 'Nhịp tim đang đập khá nhanh' : 'Nhịp tim thấp hơn bình thường',
        message: `Nhịp tim của ${memberName} là ${heart_rate} bpm (mức bình thường lúc nghỉ: 60-100 bpm).`,
        details: [`Nhịp tim ghi nhận: ${heart_rate} bpm`],
        recommendation: 'Khuyên người thân hít thở sâu, nghỉ ngơi tại chỗ và kiểm tra lại sau 15 phút.',
      };
    }

    // 5. Trạng thái bình thường / Tối ưu
    return {
      status: 'good',
      badgeText: 'CHỈ SỐ RẤT TỐT',
      badgeColor: '#10B981',
      bgLight: '#ECFDF5',
      borderColor: '#A7F3D0',
      icon: '🩺',
      headline: 'Sức khỏe ổn định theo chuẩn WHO',
      message:
        systolic && diastolic
          ? `Chỉ số huyết áp (${systolic}/${diastolic} mmHg) và sức khỏe của ${memberName} đang ở trạng thái tối ưu! Tiếp tục duy trì nhé.`
          : `Các chỉ số đo gần nhất của ${memberName} đang ở mức an toàn. Tiếp tục duy trì nhé.`,
      details: [
        systolic && diastolic ? `Huyết áp: ${systolic}/${diastolic} mmHg (Rất chuẩn)` : 'Chưa có số đo huyết áp gần đây',
        heart_rate ? `Nhịp tim: ${heart_rate} bpm (Nhịp xoang đều đặn)` : 'Nhịp tim ổn định',
        blood_sugar ? `Đường huyết: ${blood_sugar} mmol/L` : 'Các chỉ số khác bình thường',
      ],
      recommendation: 'Duy trì chế độ ăn nhiều rau xanh, uống đủ 2 lít nước mỗi ngày và tập thể dục nhẹ nhàng 30 phút.',
    };
  }, [memberName, latestVital]);

  return (
    <>
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={() => setShowDetailModal(true)}
        style={[
          styles.bubbleCard,
          {
            backgroundColor: insight.bgLight,
            borderColor: insight.borderColor,
          },
          shadows.soft,
        ]}
      >
        {/* Top bar with doctor avatar & status pill */}
        <View style={styles.bubbleTopBar}>
          <View style={styles.doctorHeader}>
            <View style={styles.doctorAvatar}>
              <Text style={styles.doctorIcon}>🤖</Text>
              <View
                style={[
                  styles.statusDot,
                  { backgroundColor: insight.badgeColor },
                ]}
              />
            </View>
            <View style={styles.doctorNameCol}>
              <Text style={styles.assistantTitle}>Trợ lý Bác sĩ AI</Text>
              <Text style={styles.monitoredFor}>Đang giám sát: {memberName}</Text>
            </View>
          </View>

          <View style={[styles.badgePill, { backgroundColor: insight.badgeColor }]}>
            <Text style={styles.badgePillText}>{insight.badgeText}</Text>
          </View>
        </View>

        {/* Message bubble speech */}
        <View style={styles.messageBox}>
          <Text style={styles.messageHeadline}>
            {insight.icon} {insight.headline}
          </Text>
          <Text style={styles.messageContent} numberOfLines={3}>
            {insight.message}
          </Text>
        </View>

        {/* Tap to view more prompt */}
        <View style={styles.bottomCtaRow}>
          <Text style={[styles.ctaText, { color: insight.badgeColor }]}>
            Chạm để xem phân tích lâm sàng & giải pháp ›
          </Text>
        </View>
      </TouchableOpacity>

      {/* Modal Chi tiết chẩn đoán Bác sĩ AI */}
      <Modal
        visible={showDetailModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowDetailModal(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowDetailModal(false)}
        >
          <TouchableWithoutFeedback>
            <View style={[styles.modalContent, shadows.medium]}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <Text style={styles.modalDoctorEmoji}>🩺</Text>
                <View>
                  <Text style={styles.modalTitle}>Nhận định Bác sĩ AI</Text>
                  <Text style={styles.modalSub}>Hồ sơ thành viên: {memberName}</Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setShowDetailModal(false)}
                style={styles.closeBtn}
              >
                <Text style={styles.closeBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalScroll}>
              <View
                style={[
                  styles.insightBanner,
                  { backgroundColor: insight.bgLight, borderColor: insight.borderColor },
                ]}
              >
                <Text style={styles.bannerIcon}>{insight.icon}</Text>
                <Text style={[styles.bannerTitle, { color: insight.badgeColor }]}>
                  {insight.badgeText}
                </Text>
                <Text style={styles.bannerMessage}>{insight.message}</Text>
              </View>

              <Text style={styles.sectionHeader}>📋 Chi tiết chỉ số sinh học:</Text>
              {insight.details.map((d, i) => (
                <View key={i} style={styles.detailRow}>
                  <Text style={styles.bulletDot}>•</Text>
                  <Text style={styles.detailText}>{d}</Text>
                </View>
              ))}

              <Text style={styles.sectionHeader}>💡 Lời khuyên & Hướng xử lý y tế:</Text>
              <View style={styles.recommendationCard}>
                <Text style={styles.recommendationText}>{insight.recommendation}</Text>
              </View>

              <View style={styles.modalActionsCol}>
                {onNavigateToChat ? (
                  <TouchableOpacity
                    style={[styles.primaryActionBtn, { backgroundColor: colors.primary }]}
                    onPress={() => {
                      setShowDetailModal(false);
                      onNavigateToChat();
                    }}
                  >
                    <Text style={styles.actionBtnText}>💬 Hỏi AI chi tiết hơn trong Chat</Text>
                  </TouchableOpacity>
                ) : null}

                {onRecordVital ? (
                  <TouchableOpacity
                    style={[styles.secondaryActionBtn, { borderColor: colors.primary }]}
                    onPress={() => {
                      setShowDetailModal(false);
                      onRecordVital();
                    }}
                  >
                    <Text style={[styles.actionBtnText, { color: colors.primary }]}>
                      🩸 Ghi nhận chỉ số mới
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </ScrollView>
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  bubbleCard: {
    marginHorizontal: spacing.md,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
    borderRadius: borderRadius.lg,
    borderWidth: 1.5,
    padding: spacing.md,
  },
  bubbleTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  doctorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  doctorAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    position: 'relative',
  },
  doctorIcon: {
    fontSize: 20,
  },
  statusDot: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#FFF',
  },
  doctorNameCol: {
    marginLeft: 10,
  },
  assistantTitle: {
    ...typography.bodyBold,
    color: colors.textPrimary,
    fontSize: 14,
  },
  monitoredFor: {
    ...typography.caption,
    color: colors.textSecondary,
    fontSize: 11,
  },
  badgePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: borderRadius.full,
  },
  badgePillText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '700',
  },
  messageBox: {
    marginTop: 4,
  },
  messageHeadline: {
    ...typography.bodyBold,
    color: colors.textPrimary,
    fontSize: 13,
    marginBottom: 3,
  },
  messageContent: {
    ...typography.caption,
    color: colors.textSecondary,
    lineHeight: 18,
  },
  bottomCtaRow: {
    marginTop: 8,
    alignItems: 'flex-end',
  },
  ctaText: {
    fontSize: 11,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    maxHeight: '85%',
    paddingBottom: spacing.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  modalDoctorEmoji: {
    fontSize: 26,
    marginRight: spacing.sm,
  },
  modalTitle: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  modalSub: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  closeBtn: {
    padding: spacing.xs,
  },
  closeBtnText: {
    fontSize: 18,
    color: colors.textSecondary,
    fontWeight: 'bold',
  },
  modalScroll: {
    padding: spacing.md,
  },
  insightBanner: {
    borderRadius: borderRadius.lg,
    borderWidth: 1.5,
    padding: spacing.md,
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  bannerIcon: {
    fontSize: 32,
    marginBottom: 4,
  },
  bannerTitle: {
    ...typography.bodyBold,
    fontSize: 14,
    marginBottom: 4,
  },
  bannerMessage: {
    ...typography.body,
    textAlign: 'center',
    color: colors.textPrimary,
    lineHeight: 20,
  },
  sectionHeader: {
    ...typography.bodyBold,
    color: colors.textPrimary,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 6,
    paddingLeft: 4,
  },
  bulletDot: {
    fontSize: 14,
    color: colors.primary,
    marginRight: 8,
    marginTop: -2,
  },
  detailText: {
    ...typography.caption,
    color: colors.textPrimary,
    flex: 1,
    lineHeight: 18,
  },
  recommendationCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: borderRadius.md,
    borderLeftWidth: 4,
    borderLeftColor: colors.primary,
    padding: spacing.sm + 2,
    marginBottom: spacing.md,
  },
  recommendationText: {
    ...typography.caption,
    color: colors.textPrimary,
    lineHeight: 20,
  },
  modalActionsCol: {
    marginTop: spacing.sm,
  },
  primaryActionBtn: {
    paddingVertical: spacing.sm + 4,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    marginBottom: spacing.xs + 2,
  },
  secondaryActionBtn: {
    paddingVertical: spacing.sm + 4,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    borderWidth: 1.5,
  },
  actionBtnText: {
    ...typography.bodyBold,
    color: '#FFF',
  },
});
