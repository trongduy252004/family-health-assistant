import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { aiAutomationService, ProactiveBriefingData } from '../../api/aiAutomation.service';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';

import { AppIcon } from '../common/AppIcon';
interface ProactiveBriefingCardProps {
  memberId?: string;
  memberName?: string;
  onOpenVoiceLogger: () => void;
  onOpenDoctorSummary: () => void;
}

export const ProactiveBriefingCard: React.FC<ProactiveBriefingCardProps> = ({
  memberId,
  memberName,
  onOpenVoiceLogger,
  onOpenDoctorSummary,
}) => {
  const [briefing, setBriefing] = useState<ProactiveBriefingData | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchBriefing = useCallback(async () => {
    if (!memberId) return;
    setLoading(true);
    try {
      const data = await aiAutomationService.getProactiveBriefing(memberId);
      setBriefing(data);
    } catch (e) {
      console.warn('Lỗi lấy báo cáo AI chủ động:', e);
    } finally {
      setLoading(false);
    }
  }, [memberId]);

  useEffect(() => {
    fetchBriefing();
  }, [fetchBriefing]);

  if (!memberId) return null;

  const getStatusBadgeConfig = (status?: string) => {
    switch (status) {
      case 'critical':
        return { bg: '#FEE2E2', border: '#EF4444', text: '#DC2626', label: 'Báo động' };
      case 'needs_attention':
        return { bg: '#FEF3C7', border: '#F59E0B', text: '#D97706', label: 'Cần lưu ý' };
      case 'excellent':
        return { bg: '#DCFCE7', border: '#22C55E', text: '#15803D', label: 'Rất tốt' };
      default:
        return { bg: '#E0F2FE', border: '#0EA5E9', text: '#0369A1', label: 'Ổn định' };
    }
  };

  const badgeConfig = getStatusBadgeConfig(briefing?.overallStatus);

  return (
    <View style={styles.cardContainer}>
      {/* Header Banner */}
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <View style={styles.aiBadge}>
            <AppIcon name="star-four-points-outline" style={styles.aiBadgeIcon} standalone />
            <Text style={styles.aiBadgeText}>AI Sức Khỏe Tự Động</Text>
          </View>
        </View>

        <View style={styles.headerRight}>
          {loading ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <View
              style={[
                styles.statusPill,
                { backgroundColor: badgeConfig.bg, borderColor: badgeConfig.border },
              ]}
            >
              <Text style={[styles.statusPillText, { color: badgeConfig.text }]}>
                {briefing?.overallStatusLabel || badgeConfig.label}
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* Main Content Area */}
      {loading && !briefing ? (
        <View style={styles.loadingBox}>
          <Text style={styles.loadingBoxText}>Đang tổng hợp dữ liệu sinh hiệu & phác đồ...</Text>
        </View>
      ) : briefing ? (
        <View style={styles.contentBody}>
          {/* Vitals & Adherence highlights */}
          <View style={styles.metricsRow}>
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>Huyết áp TB</Text>
              <Text style={styles.metricValue}>
                {briefing.vitalsSummary.avgSysBp > 0
                  ? `${briefing.vitalsSummary.avgSysBp}/${briefing.vitalsSummary.avgDiaBp}`
                  : '--'}
              </Text>
              <Text style={styles.metricSub}>{briefing.vitalsSummary.stabilityText}</Text>
            </View>

            <View style={styles.metricDivider} />

            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>Tuân thủ phác đồ</Text>
              <Text style={styles.metricValue}>
                {briefing.treatmentAdherence.adherenceRate}%
              </Text>
              <Text style={styles.metricSub} numberOfLines={1}>
                {briefing.treatmentAdherence.nextDoseInfo || 'Đúng lịch'}
              </Text>
            </View>

            <View style={styles.metricDivider} />

            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>Nguy cơ tim mạch</Text>
              <Text
                style={[
                  styles.metricValue,
                  {
                    color:
                      briefing.aiPrognosis.cardioRiskLevel === 'Báo động'
                        ? '#DC2626'
                        : briefing.aiPrognosis.cardioRiskLevel === 'Cần lưu ý'
                        ? '#D97706'
                        : '#15803D',
                  },
                ]}
              >
                {briefing.aiPrognosis.cardioRiskLevel}
              </Text>
              <Text style={styles.metricSub}>AI Tiên lượng</Text>
            </View>
          </View>

          {/* AI Prognosis Quote */}
          {briefing.aiPrognosis.prognosisText ? (
            <View style={styles.prognosisBox}>
              <Text style={styles.prognosisText}>
                <AppIcon name="lightbulb-on-outline" /> <Text style={styles.prognosisBold}>Dự báo:</Text> {briefing.aiPrognosis.prognosisText}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* AI Automation Quick Action Footer */}
      <View style={styles.actionFooter}>
        <TouchableOpacity
          style={styles.voiceActionButton}
          onPress={onOpenVoiceLogger}
          activeOpacity={0.8}
        >
          <AppIcon name="microphone-outline" style={styles.voiceActionIcon} standalone />
          <Text style={styles.voiceActionText}>Nhập giọng nói/Text</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.summaryActionButton}
          onPress={onOpenDoctorSummary}
          activeOpacity={0.8}
        >
          <AppIcon name="file-document-outline" style={styles.summaryActionIcon} standalone />
          <Text style={styles.summaryActionText}>Tóm tắt cho Bác sĩ</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1.5,
    borderColor: '#E0E7FF',
    ...shadows.soft,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  aiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  aiBadgeIcon: {
    fontSize: 13,
    marginRight: 4,
  },
  aiBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4F46E5',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  loadingBox: {
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  loadingBoxText: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  contentBody: {
    marginTop: 2,
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  metricItem: {
    flex: 1,
    alignItems: 'center',
  },
  metricDivider: {
    width: 1,
    height: '80%',
    backgroundColor: '#E2E8F0',
    alignSelf: 'center',
  },
  metricLabel: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  metricValue: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    marginVertical: 2,
  },
  metricSub: {
    fontSize: 10,
    color: '#94A3B8',
    textAlign: 'center',
  },
  prognosisBox: {
    backgroundColor: '#FAF5FF',
    padding: 8,
    borderRadius: 10,
    marginTop: spacing.xs,
    borderWidth: 1,
    borderColor: '#F3E8FF',
  },
  prognosisText: {
    fontSize: 12,
    color: '#6B21A8',
    lineHeight: 16,
  },
  prognosisBold: {
    fontWeight: '700',
  },
  actionFooter: {
    flexDirection: 'row',
    gap: 8,
    marginTop: spacing.sm,
  },
  voiceActionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F3F4F6',
    paddingVertical: 9,
    borderRadius: 12,
  },
  voiceActionIcon: {
    fontSize: 14,
    marginRight: 6,
  },
  voiceActionText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#374151',
  },
  summaryActionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2FF',
    paddingVertical: 9,
    borderRadius: 12,
  },
  summaryActionIcon: {
    fontSize: 14,
    marginRight: 6,
  },
  summaryActionText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4F46E5',
  },
});
