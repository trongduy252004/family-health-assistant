import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { aiService } from '../../api/ai.service';
import { useSeniorMode } from '../../context/SeniorModeContext';

interface DrugInteractionBannerProps {
  medicationNames: string[];
}

export const DrugInteractionBanner: React.FC<DrugInteractionBannerProps> = ({ medicationNames }) => {
  const { scaleFont } = useSeniorMode();
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [expanded, setExpanded] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;
    if (!medicationNames || medicationNames.length < 2) {
      setResult(null);
      return;
    }

    const check = async () => {
      setLoading(true);
      try {
        const data = await aiService.checkDrugInteractions(medicationNames);
        if (isMounted) setResult(data);
      } catch (err) {
        if (isMounted) {
          // Fallback rule check
          const lower = medicationNames.map((m) => m.toLowerCase());
          if (lower.some((m) => m.includes('aspirin')) && lower.some((m) => m.includes('warfarin'))) {
            setResult({
              hasInteraction: true,
              severity: 'critical',
              conflictingDrugs: ['Aspirin', 'Warfarin'],
              warningMessage: 'Tăng nguy cơ xuất huyết nghiêm trọng (chảy máu dạ dày, xuất huyết não).',
              clinicalAdvice: 'Cần chỉ định và theo dõi sát sao từ bác sĩ chuyên khoa.',
            });
          }
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    check();
    return () => {
      isMounted = false;
    };
  }, [medicationNames]);

  if (loading) {
    return (
      <View style={styles.loadingBox}>
        <ActivityIndicator size="small" color="#2563EB" />
        <Text style={styles.loadingText}>Đang quét tương tác thuốc tự động (Medisafe Engine)...</Text>
      </View>
    );
  }

  if (!result || !result.hasInteraction) {
    return null;
  }

  const isCritical = result.severity === 'critical' || result.severity === 'severe';

  return (
    <View style={[styles.container, isCritical ? styles.containerCritical : styles.containerWarning]}>
      <TouchableOpacity onPress={() => setExpanded(!expanded)} style={styles.headerRow}>
        <Text style={styles.warningIcon}>{isCritical ? '🛑' : '⚠️'}</Text>
        <View style={styles.textCol}>
          <Text
            style={[
              styles.title,
              { color: isCritical ? '#991B1B' : '#92400E', fontSize: scaleFont(13) },
            ]}
          >
            CẢNH BÁO TƯƠNG TÁC THUỐC ({result.conflictingDrugs?.join(' + ')})
          </Text>
          <Text
            style={[
              styles.subtitle,
              { color: isCritical ? '#B91C1C' : '#B45309', fontSize: scaleFont(12) },
            ]}
            numberOfLines={expanded ? undefined : 2}
          >
            {result.warningMessage}
          </Text>
        </View>
        <Text style={styles.expandText}>{expanded ? '▲' : '▼'}</Text>
      </TouchableOpacity>

      {expanded && (
        <View style={styles.expandedContent}>
          <Text style={[styles.adviceLabel, { fontSize: scaleFont(12) }]}>
            💡 Lời khuyên lâm sàng:
          </Text>
          <Text style={[styles.adviceText, { fontSize: scaleFont(12) }]}>
            {result.clinicalAdvice}
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1.5,
  },
  containerCritical: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
  },
  containerWarning: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FCD34D',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  warningIcon: {
    fontSize: 20,
  },
  textCol: {
    flex: 1,
  },
  title: {
    fontWeight: '800',
    marginBottom: 2,
  },
  subtitle: {
    lineHeight: 18,
  },
  expandText: {
    color: '#64748B',
    fontSize: 12,
    paddingTop: 2,
  },
  expandedContent: {
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.06)',
    paddingTop: 8,
  },
  adviceLabel: {
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 2,
  },
  adviceText: {
    color: '#334155',
    lineHeight: 18,
  },
  loadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
    gap: 8,
  },
  loadingText: {
    color: '#64748B',
    fontSize: 12,
  },
});
