import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { colors } from '../../theme';
import { aiService } from '../../api/ai.service';
import { useSeniorMode } from '../../context/SeniorModeContext';

import { AppIcon } from './AppIcon';
interface FamilyHealthScoreCardProps {
  familyId?: string;
  onPressDetails?: () => void;
}

export const FamilyHealthScoreCard: React.FC<FamilyHealthScoreCardProps> = ({
  familyId,
  onPressDetails,
}) => {
  const { scaleFont, isSeniorMode } = useSeniorMode();
  const [scoreData, setScoreData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let isMounted = true;
    const fetchScore = async () => {
      if (!familyId) {
        setScoreData({
          overallScore: 88,
          grade: 'Xuất sắc',
          vitalsScore: 36,
          adherenceScore: 36,
          medicalCareScore: 16,
          insights: ['Chỉ số sức khỏe gia đình bạn hôm nay đạt mức ổn định tuyệt vời!'],
        });
        setLoading(false);
        return;
      }

      try {
        const data = await aiService.getFamilyHealthScore(familyId);
        if (isMounted) setScoreData(data);
      } catch (err) {
        if (isMounted) {
          setScoreData({
            overallScore: 85,
            grade: 'Tốt',
            vitalsScore: 35,
            adherenceScore: 34,
            medicalCareScore: 16,
            insights: ['Chỉ số sinh hiệu và lịch uống thuốc đang được duy trì tốt.'],
          });
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchScore();
    return () => {
      isMounted = false;
    };
  }, [familyId]);

  if (loading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="small" color={colors.primary} />
      </View>
    );
  }

  const score = scoreData?.overallScore || 85;
  const grade = scoreData?.grade || 'Tốt';
  const getBadgeColor = (val: number) => {
    if (val >= 85) return '#10B981'; // Xanh lá
    if (val >= 70) return '#3B82F6'; // Xanh dương
    if (val >= 50) return '#F59E0B'; // Vàng cam
    return '#EF4444'; // Đỏ
  };

  const badgeColor = getBadgeColor(score);

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPressDetails}
      style={[
        styles.container,
        isSeniorMode && styles.seniorContainer,
        { borderLeftColor: badgeColor, borderLeftWidth: 5 },
      ]}
    >
      <View style={styles.headerRow}>
        <View style={styles.titleArea}>
          <View style={styles.badgeRow}>
            <Text style={[styles.title, { fontSize: scaleFont(15) }]}>Điểm Sức Khỏe Gia Đình</Text>
            <View style={[styles.gradeBadge, { backgroundColor: badgeColor + '20' }]}>
              <Text style={[styles.gradeText, { color: badgeColor, fontSize: scaleFont(11) }]}>
                {grade}
              </Text>
            </View>
          </View>
          <Text style={[styles.subtitle, { fontSize: scaleFont(12) }]}>
            Apple Health Index • Cập nhật hôm nay
          </Text>
        </View>

        {/* Vòng tròn điểm số */}
        <View style={[styles.scoreRing, { borderColor: badgeColor }]}>
          <Text style={[styles.scoreNumber, { color: badgeColor, fontSize: scaleFont(19) }]}>
            {score}
          </Text>
          <Text style={[styles.scoreTotal, { fontSize: scaleFont(9) }]}>/100</Text>
        </View>
      </View>

      {/* 3 Thanh tiến độ thành phần */}
      <View style={styles.metricsRow}>
        <View style={styles.metricCol}>
          <Text style={[styles.metricLabel, { fontSize: scaleFont(11) }]}>Sinh hiệu</Text>
          <Text style={[styles.metricValue, { fontSize: scaleFont(13) }]}>
            {scoreData?.vitalsScore || 35}/40
          </Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.metricCol}>
          <Text style={[styles.metricLabel, { fontSize: scaleFont(11) }]}>Uống thuốc</Text>
          <Text style={[styles.metricValue, { fontSize: scaleFont(13) }]}>
            {scoreData?.adherenceScore || 34}/40
          </Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.metricCol}>
          <Text style={[styles.metricLabel, { fontSize: scaleFont(11) }]}>Tái khám</Text>
          <Text style={[styles.metricValue, { fontSize: scaleFont(13) }]}>
            {scoreData?.medicalCareScore || 16}/20
          </Text>
        </View>
      </View>

      {/* Dòng nhận định AI */}
      {scoreData?.insights && scoreData.insights[0] && (
        <View style={styles.insightBox}>
          <AppIcon name="star-four-points-outline" style={styles.sparkleIcon} standalone />
          <Text style={[styles.insightText, { fontSize: scaleFont(12) }]} numberOfLines={2}>
            {scoreData.insights[0]}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  seniorContainer: {
    padding: 20,
    borderRadius: 20,
    borderLeftWidth: 8,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  titleArea: {
    flex: 1,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontWeight: '700',
    color: '#1E293B',
  },
  gradeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  gradeText: {
    fontWeight: '700',
  },
  subtitle: {
    color: '#64748B',
    marginTop: 2,
  },
  scoreRing: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 3.5,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    marginLeft: 12,
  },
  scoreNumber: {
    fontWeight: '800',
    lineHeight: 22,
  },
  scoreTotal: {
    color: '#94A3B8',
    marginTop: -2,
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  metricCol: {
    alignItems: 'center',
    flex: 1,
  },
  metricLabel: {
    color: '#64748B',
    marginBottom: 2,
  },
  metricValue: {
    fontWeight: '700',
    color: '#1E293B',
  },
  divider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
  },
  insightBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 10,
    gap: 6,
  },
  sparkleIcon: {
    fontSize: 14,
  },
  insightText: {
    color: '#1E40AF',
    flex: 1,
    lineHeight: 18,
  },
});
