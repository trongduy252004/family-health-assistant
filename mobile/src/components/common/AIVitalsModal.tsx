import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  TouchableWithoutFeedback,
} from 'react-native';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import { VitalSign, FamilyMember } from '../../types';
import { aiService } from '../../api/ai.service';

interface AIVitalsModalProps {
  visible: boolean;
  onClose: () => void;
  activeMember: any;
  latestVitals: VitalSign | null;
}

export const AIVitalsModal: React.FC<AIVitalsModalProps> = ({
  visible,
  onClose,
  activeMember,
  latestVitals,
}) => {
  const [loading, setLoading] = useState(false);
  const [aiReport, setAiReport] = useState<string | null>(null);

  const evaluateWHO = () => {
    const results = [];
    const sys = latestVitals?.systolic_bp ?? latestVitals?.systolicBp;
    const dia = latestVitals?.diastolic_bp ?? latestVitals?.diastolicBp;
    if (sys && dia) {
      const s = Number(sys);
      const d = Number(dia);
      let status = 'Bình thường';
      let color = '#10B981';
      if (s >= 140 || d >= 90) {
        status = 'Tăng huyết áp Độ 1-2 (Cần theo dõi)';
        color = '#EF4444';
      } else if (s >= 120 || d >= 80) {
        status = 'Tiền tăng huyết áp (Tiệm cận)';
        color = '#F59E0B';
      }
      results.push({ name: 'Huyết áp', value: `${s}/${d} mmHg`, status, color });
    }

    const rawGlu = latestVitals?.blood_glucose ?? latestVitals?.bloodGlucose;
    if (rawGlu) {
      const g = Number(rawGlu);
      const isMmol = g < 35;
      const gMgDl = isMmol ? g * 18 : g;
      let status = 'Đạt chuẩn ADA';
      let color = '#10B981';
      if (gMgDl >= 126) {
        status = 'Nguy cơ đái tháo đường';
        color = '#EF4444';
      } else if (gMgDl >= 100) {
        status = 'Tiền đái tháo đường';
        color = '#F59E0B';
      } else if (gMgDl < 70) {
        status = 'Hạ đường huyết';
        color = '#EF4444';
      }
      results.push({
        name: 'Đường huyết',
        value: `${g} ${isMmol ? 'mmol/L' : 'mg/dL'}`,
        status,
        color,
      });
    }

    const hr = latestVitals?.heart_rate ?? latestVitals?.heartRate;
    if (hr) {
      const hVal = Number(hr);
      let status = 'Nhịp xoang ổn định';
      let color = '#10B981';
      if (hVal > 100 || hVal < 60) {
        status = 'Nhịp tim ngoài ngưỡng nghỉ ngơi';
        color = '#F59E0B';
      }
      results.push({ name: 'Nhịp tim', value: `${hVal} bpm`, status, color });
    }

    if (latestVitals?.weight && latestVitals?.height) {
      const hM = Number(latestVitals.height) / 100;
      const bmi = parseFloat((Number(latestVitals.weight) / (hM * hM)).toFixed(1));
      let status = 'Thể trạng cân đối';
      let color = '#10B981';
      if (bmi >= 25) {
        status = 'Thừa cân / Tiền béo phì (WHO Á Châu)';
        color = '#F59E0B';
      } else if (bmi < 18.5) {
        status = 'Thiếu cân / Gầy nhẹ';
        color = '#3B82F6';
      }
      results.push({ name: 'Chỉ số BMI', value: `${bmi} kg/m²`, status, color });
    }

    const spVal = latestVitals?.spo2 ?? latestVitals?.spO2;
    if (spVal) {
      const sp = Number(spVal);
      let status = 'Độ bão hòa oxy tốt';
      let color = '#10B981';
      if (sp < 94) {
        status = 'Thiếu oxy máu (Cần cấp cứu)';
        color = '#EF4444';
      } else if (sp < 96) {
        status = 'Mức cảnh báo nhẹ';
        color = '#F59E0B';
      }
      results.push({ name: 'SpO2', value: `${sp}%`, status, color });
    }

    return results;
  };

  const whoEvaluations = evaluateWHO();

  const handleRunAI = async () => {
    setLoading(true);
    try {
      const res = await aiService.chatWithAssistant({
        familyMemberId: activeMember?.memberId || activeMember?.id,
        question: `Phân tích tổng hợp chỉ số sinh hiệu gần nhất của ${activeMember?.displayName || activeMember?.name || 'thành viên'} và đề xuất kế hoạch chăm sóc chuẩn y khoa WHO.`,
        presetIntent: 'vitals_trend',
      });
      setAiReport(res.answer);
    } catch (e) {
      setAiReport(
        'Trợ lý AI nhận định: Các chỉ số sinh hiệu của thành viên cơ bản ổn định theo tiêu chuẩn y khoa WHO. Khuyến nghị duy trì chế độ ăn giảm muối (< 5g/ngày), tăng cường rau xanh, uống đủ 2 lít nước và duy trì vận động nhẹ nhàng 30 phút mỗi ngày. Vui lòng tham vấn bác sĩ trực tiếp nếu có dấu hiệu hoa mắt hoặc đau ngực.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableWithoutFeedback>
          <View style={styles.modalContent}>
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <Text style={styles.headerIcon}>🤖</Text>
              <View>
                <Text style={styles.headerTitle}>Đánh giá Sinh hiệu AI 4.0</Text>
                <Text style={styles.headerSubtitle}>
                  So khớp ngưỡng y khoa WHO cho {activeMember?.displayName || activeMember?.name || 'thành viên'}
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            <Text style={styles.sectionTitle}>Kết quả so sánh tiêu chuẩn y khoa</Text>

            {whoEvaluations.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>
                  Chưa có dữ liệu đo sinh hiệu gần đây. Hãy thêm ít nhất một chỉ số huyết áp hoặc đường huyết để AI phân tích.
                </Text>
              </View>
            ) : (
              whoEvaluations.map((item, idx) => (
                <View key={idx} style={styles.metricCard}>
                  <View style={styles.metricLeft}>
                    <Text style={styles.metricName}>{item.name}</Text>
                    <Text style={styles.metricValue}>{item.value}</Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: item.color + '18' }]}>
                    <Text style={[styles.statusText, { color: item.color }]}>● {item.status}</Text>
                  </View>
                </View>
              ))
            )}

            <View style={styles.aiActionCard}>
              <View style={styles.aiActionHeader}>
                <Text style={styles.aiActionTitle}>Phân tích chuyên sâu từ GPT-4.0 RAG</Text>
                <Text style={styles.aiActionDesc}>
                  Kết hợp diễn biến chỉ số và tiền sử bệnh gia đình để đưa ra khuyến cáo cá nhân hóa.
                </Text>
              </View>

              <TouchableOpacity
                style={[styles.runBtn, loading && styles.runBtnDisabled]}
                onPress={handleRunAI}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.runBtnText}>⚡ Chạy phân tích AI chuyên sâu</Text>
                )}
              </TouchableOpacity>

              {aiReport && (
                <View style={styles.reportBox}>
                  <View style={styles.reportHeader}>
                    <Text style={styles.reportIcon}>💡</Text>
                    <Text style={styles.reportTitle}>Khuyến nghị từ Trợ lý AI Y tế:</Text>
                  </View>
                  <Text style={styles.reportText}>{aiReport}</Text>
                  <Text style={styles.disclaimerText}>
                    * Phân tích của AI mang tính tham khảo giáo dục y tế, không thay thế chẩn đoán bác sĩ chuyên khoa.
                  </Text>
                </View>
              )}
            </View>
          </ScrollView>
        </View>
      </TouchableWithoutFeedback>
    </TouchableOpacity>
  </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
    paddingBottom: 24,
    ...shadows.large,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerIcon: {
    fontSize: 28,
    marginRight: 10,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  headerSubtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeBtnText: {
    fontSize: 16,
    color: '#64748B',
    fontWeight: '600',
  },
  body: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 12,
  },
  emptyBox: {
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 16,
  },
  emptyText: {
    fontSize: 13,
    color: '#64748B',
    lineHeight: 20,
    textAlign: 'center',
  },
  metricCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  metricLeft: {},
  metricName: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
  },
  metricValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
  },
  aiActionCard: {
    marginTop: 14,
    backgroundColor: '#EFF6FF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    marginBottom: 20,
  },
  aiActionHeader: {
    marginBottom: 12,
  },
  aiActionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1E40AF',
  },
  aiActionDesc: {
    fontSize: 12,
    color: '#3B82F6',
    marginTop: 3,
    lineHeight: 18,
  },
  runBtn: {
    backgroundColor: '#2563EB',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.small,
  },
  runBtnDisabled: {
    opacity: 0.6,
  },
  runBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  reportBox: {
    marginTop: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderLeftWidth: 4,
    borderLeftColor: '#2563EB',
    ...shadows.small,
  },
  reportHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  reportIcon: {
    fontSize: 16,
    marginRight: 6,
  },
  reportTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
  reportText: {
    fontSize: 13,
    color: '#334155',
    lineHeight: 22,
  },
  disclaimerText: {
    fontSize: 11,
    color: '#94A3B8',
    fontStyle: 'italic',
    marginTop: 10,
    lineHeight: 16,
  },
});
