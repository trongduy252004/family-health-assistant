import React, { useState, useCallback, useMemo } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
  Platform,
} from 'react-native';

const showAppAlert = (title: string, message: string) => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.alert(`${title}\n${message}`);
  } else {
    Alert.alert(title, message);
  }
};
import { vaccineService } from '../../api/vaccine.service';
import { familyService } from '../../api/family.service';
import { VaccineScheduleItem, RootStackParamList } from '../../types';
import { BirthDateInputModal } from './BirthDateInputModal';
import { CalendarPicker } from '../../components/common/CalendarPicker';
import { requestLocalNotificationPermission, syncVaccineReminders } from '../../utils/notifications';

interface VaccineScheduleViewProps {
  memberId: string;
  memberName: string;
  canEdit?: boolean;
}

function getSingleDiseaseNames(value: string): string[] {
  const normalized = value.replace(/\([^)]*\)/g, '').trim();
  if (/não mô cầu/i.test(normalized)) {
    if (/nhóm B\s+và\s+C/i.test(normalized)) return ['Bệnh do não mô cầu nhóm B và C'];
    if (/nhóm A,\s*C,\s*W,\s*Y/i.test(normalized)) return ['Bệnh do não mô cầu các nhóm A, C, W và Y'];
    return ['Bệnh do não mô cầu'];
  }
  if (/viêm gan A\s+và\s+B/i.test(normalized)) return ['Viêm gan siêu vi A', 'Viêm gan siêu vi B'];
  const fullNames: Record<string, string> = {
    'lao': 'Bệnh lao',
    'viêm gan B': 'Viêm gan siêu vi B',
    'viêm gan A': 'Viêm gan siêu vi A',
    'hib': 'Bệnh do vi khuẩn Haemophilus influenzae type b (Hib)',
    'bệnh do hib': 'Bệnh do vi khuẩn Haemophilus influenzae type b (Hib)',
    'bệnh do phế cầu': 'Bệnh do vi khuẩn phế cầu',
    'bệnh do hpv': 'Nhiễm vi rút papilloma ở người (HPV)',
  };
  return [...new Set(normalized.split(/,|\s+và\s+/i).map((d) => {
    const name = d.trim();
    return fullNames[name.toLocaleLowerCase('vi')] || name;
  }).filter(Boolean))];
}

function getAgeOnlyLabel(group?: string, months?: number): string {
  const source = group || '';
  if (/sơ sinh/i.test(source)) return 'Sơ sinh';
  const match = source.match(/(?:từ|trên|dưới)\s+\d+\s*(?:(?:đến|[–-])\s*(?:dưới\s+)?\d+\s*)?(?:tuần|tháng|tuổi)|\d+\s*(?:(?:đến|[–-])\s*(?:dưới\s+)?\d+\s*)?(?:tuần|tháng|tuổi)/i);
  if (match) return match[0].replace(/\s+/g, ' ').trim();
  if (months === 0) return 'Sơ sinh';
  if (months === undefined) return 'Theo lịch bác sĩ';
  if (months < 12) return `${months} tháng`;
  const years = Math.floor(months / 12);
  const remainder = months % 12;
  return remainder ? `${years} tuổi ${remainder} tháng` : `${years} tuổi`;
}

/**
 * Màn hình Tiêm chủng — Luồng ưu tiên cho trẻ em
 *
 * Luồng:
 * 1. Lấy DOB từ hồ sơ tài khoản/người phụ thuộc → yêu cầu xác nhận, có thể chỉnh sửa
 * 2. Tổng quan: mũi tiếp theo, quá hạn, đã ghi nhận + nút "Thêm mũi đã tiêm"
 * 3. Timeline: Quá hạn → Sắp đến → Đã tiêm (collapsible)
 * 4. Modal ghi nhận mũi: không có giá trị mặc định giả
 */
export const VaccineScheduleView: React.FC<VaccineScheduleViewProps> = ({
  memberId,
  memberName,
  canEdit = true,
}) => {
  const [schedules, setSchedules] = useState<VaccineScheduleItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [generating, setGenerating] = useState<boolean>(false);
  const [needsBirthDate, setNeedsBirthDate] = useState<boolean>(false);
  const [suggestedBirthDate, setSuggestedBirthDate] = useState<string | undefined>();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  // Add custom vaccine modal
  const [showAddCustomModal, setShowAddCustomModal] = useState(false);
  const [showCustomDatePicker, setShowCustomDatePicker] = useState(false);
  const [customVaccineName, setCustomVaccineName] = useState('');
  const [customScheduledDate, setCustomScheduledDate] = useState('');
  const [customAdministeredDate, setCustomAdministeredDate] = useState('');
  const [customLocation, setCustomLocation] = useState('');
  const [customBatch, setCustomBatch] = useState('');
  const [customNotes, setCustomNotes] = useState('');
  const [savingCustom, setSavingCustom] = useState(false);

  const diseaseCards = useMemo(() => {
    const groups = new Map<string, { name: string; items: VaccineScheduleItem[] }>();
    schedules.forEach((item) => {
      getSingleDiseaseNames(item.disease_prevented || item.vaccine_name).forEach((name) => {
        const key = name.toLocaleLowerCase('vi');
        if (!groups.has(key)) groups.set(key, { name, items: [] });
        groups.get(key)!.items.push(item);
      });
    });
    return [...groups.values()].map((group) => {
      const byDose = new Map<number, VaccineScheduleItem[]>();
      group.items.forEach((item) => {
        const dose = Number(item.dose_order) || 1;
        byDose.set(dose, [...(byDose.get(dose) || []), item]);
      });
      const completed = [...byDose.values()].filter((items) => items.some((item) => item.status === 'completed')).length;
      const total = Math.max(1, ...byDose.keys());
      const ages = [...new Set(group.items.map((item) => getAgeOnlyLabel(item.target_age_group, item.target_age_months)))];
      const nextDose = [...byDose.entries()]
        .filter(([, items]) => !items.some((item) => item.status === 'completed'))
        .sort(([a], [b]) => a - b)[0]?.[1]
        ?.sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date))[0];
      return { ...group, completed, total, ages, nextDose };
    }).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [schedules]);

  const fetchVaccines = useCallback(async () => {
    if (!memberId) return;
    setLoading(true);
    try {
      const response = await vaccineService.getMemberSchedule(memberId);
      setSchedules(response.vaccines);
      setNeedsBirthDate(response.needsBirthDate);
      setSuggestedBirthDate(response.birthDate);
      await syncVaccineReminders(response.vaccines, memberName, memberId);
    } catch (e) {
      console.warn('Lỗi lấy lịch tiêm chủng:', e);
    } finally {
      setLoading(false);
    }
  }, [memberId]);

  useFocusEffect(useCallback(() => {
    fetchVaccines();
  }, [fetchVaccines]));

  const handleBirthDateConfirm = async (birthDate: string) => {
    setGenerating(true);
    try {
      // Cập nhật ngày sinh vào hồ sơ thành viên
      await familyService.updateMemberBirthDate(memberId, memberName, birthDate);
      // Sinh lịch tiêm dựa trên ngày sinh thật
      await requestLocalNotificationPermission();
      await vaccineService.generateSchedule(memberId, birthDate);
      setNeedsBirthDate(false);
      await fetchVaccines();
      showAppAlert('Thành công', `Đã tạo hồ sơ tiêm chủng cho ${memberName}!`);
    } catch (e: any) {
      const msg = e?.response?.data?.message || e?.message || 'Không thể tạo lịch tiêm chủng.';
      showAppAlert('Lỗi', msg);
      throw e; // để modal không đóng khi lỗi
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveCustomVaccine = async () => {
    if (!customVaccineName || !customScheduledDate) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập tên vắc xin và ngày tiêm/hẹn tiêm.');
      return;
    }
    setSavingCustom(true);
    try {
      await vaccineService.addCustomVaccine({
        familyMemberId: memberId,
        vaccineName: customVaccineName,
        diseasePrevented: customVaccineName,
        scheduledDate: customScheduledDate,
        administeredDate: customAdministeredDate || undefined,
        administeredLocation: customLocation || undefined,
        batchNumber: customBatch || undefined,
        notes: customNotes || undefined,
      });
      Alert.alert('Thành công', 'Đã thêm mũi tiêm!');
      setShowAddCustomModal(false);
      setCustomVaccineName('');
      setCustomScheduledDate('');
      setCustomAdministeredDate('');
      setCustomLocation('');
      setCustomBatch('');
      setCustomNotes('');
      fetchVaccines();
    } catch (e: any) {
      Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể thêm mũi tiêm.');
    } finally {
      setSavingCustom(false);
    }
  };

  const totalCount = schedules.length;

  // Nếu đang tải
  if (loading) {
    return (
      <View style={styles.loadingBox}>
        <ActivityIndicator size="large" color="#0D9488" />
        <Text style={styles.loadingText}>Đang tải sổ tiêm chủng...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Modal xác nhận ngày sinh trước khi tạo hồ sơ tiêm chủng */}
      <BirthDateInputModal
        visible={needsBirthDate}
        memberName={memberName}
        initialBirthDate={suggestedBirthDate}
        onConfirm={handleBirthDateConfirm}
        onCancel={() => setNeedsBirthDate(false)}
      />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>

        {/* DISCLAIMER */}
        <View style={styles.disclaimerBanner}>
          <Text style={styles.disclaimerText}>
            📋 Lịch tham khảo gồm lịch Tiêm chủng mở rộng và các phác đồ dịch vụ trong danh mục bạn cung cấp. Các lựa chọn 5 trong 1/6 trong 1, OPV/IPV, Rota và phế cầu có thể thay thế nhau; không tiêm cộng dồn chỉ vì cùng xuất hiện ở đây. Đối chiếu sổ tiêm và xác nhận phác đồ với cơ sở y tế. Bật quyền thông báo để nhận nhắc trên thiết bị này.
          </Text>
        </View>

        {/* KHI CHƯA CÓ LỊCH (và đã có DOB) */}
        {!needsBirthDate && totalCount === 0 && (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyIcon}>💉</Text>
            <Text style={styles.emptyTitle}>Chưa có lịch tiêm chủng</Text>
            <Text style={styles.emptyDesc}>
              Xác nhận ngày sinh của {memberName} để tạo lịch dự kiến theo lịch Tiêm chủng mở rộng Việt Nam.
            </Text>
            {canEdit && (
              <TouchableOpacity
                style={styles.btnGenerateLarge}
                onPress={() => setNeedsBirthDate(true)}
                disabled={generating}
              >
                {generating ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.btnGenerateLargeText}>📅 Xác nhận ngày sinh để tạo lịch</Text>
                )}
              </TouchableOpacity>
            )}
          </View>
        )}

        {totalCount > 0 && (
          <>
            <Text style={styles.overviewTitle}>Lịch tiêm của {memberName}</Text>
            {diseaseCards.map((card) => (
              <TouchableOpacity
                key={card.name}
                style={styles.diseaseCard}
                activeOpacity={0.75}
                onPress={() => navigation.navigate('VaccineDiseaseDetails', { memberId, memberName, diseaseName: card.name, canEdit })}
              >
                <View style={styles.diseaseCardTop}>
                  <Text style={styles.diseaseCardName}>{card.name}</Text>
                  <Text style={styles.diseaseProgress}>{card.completed}/{card.total}</Text>
                </View>
                <Text style={styles.diseaseAge}>Độ tuổi: {card.ages.join(', ')}</Text>
              </TouchableOpacity>
            ))}
            {canEdit && (
              <TouchableOpacity style={styles.btnAddCustom} onPress={() => setShowAddCustomModal(true)} activeOpacity={0.8}>
                <Text style={styles.btnAddCustomText}>＋ Thêm bệnh/mũi đã tiêm</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </ScrollView>

      {/* ===== MODAL THÊM MŨI TÙY CHỈNH ===== */}
      <Modal visible={showAddCustomModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>➕ Thêm mũi đã tiêm</Text>
              <TouchableOpacity onPress={() => setShowAddCustomModal(false)} style={styles.modalCloseBtn}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} keyboardShouldPersistTaps="handled">
              <Text style={styles.fieldLabel}>🛡️ Loại bệnh/nhóm bệnh (*)</Text>
              <TextInput style={styles.input} value={customVaccineName} onChangeText={setCustomVaccineName}
                placeholder="Ví dụ: Cúm, viêm gan A, bệnh do phế cầu..." placeholderTextColor="#94A3B8" />

              <Text style={styles.fieldLabel}>📅 Ngày đã tiêm (*)</Text>
              <TouchableOpacity style={styles.customDateField} onPress={() => setShowCustomDatePicker(true)}>
                <Text style={customAdministeredDate ? styles.customDateValue : styles.customDatePlaceholder}>
                  {customAdministeredDate || 'Chọn ngày đã tiêm'}
                </Text>
                <Text style={styles.customDateIcon}>▦</Text>
              </TouchableOpacity>

              <Text style={styles.fieldLabel}>🏥 Cơ sở tiêm chủng</Text>
              <TextInput style={styles.input} value={customLocation} onChangeText={setCustomLocation}
                placeholder="Tên cơ sở tiêm..." placeholderTextColor="#94A3B8" />

              <Text style={styles.fieldLabel}>🏷️ Số lô vắc xin</Text>
              <TextInput style={styles.input} value={customBatch} onChangeText={setCustomBatch}
                placeholder="Lot No. trên nhãn vắc xin" placeholderTextColor="#94A3B8" />

              <Text style={styles.fieldLabel}>📝 Ghi chú</Text>
              <TextInput style={[styles.input, { height: 60 }]} value={customNotes} onChangeText={setCustomNotes}
                placeholder="Lưu ý từ cơ sở tiêm hoặc thông tin khác... Không cần ghi hãng vắc-xin." placeholderTextColor="#94A3B8" multiline />
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.btnCancel} onPress={() => setShowAddCustomModal(false)}>
                <Text style={styles.btnCancelText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btnConfirm, savingCustom && { opacity: 0.6 }]}
                onPress={handleSaveCustomVaccine}
                disabled={savingCustom}
              >
                {savingCustom ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.btnConfirmText}>Lưu mũi tiêm</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showCustomDatePicker} transparent animationType="slide" onRequestClose={() => setShowCustomDatePicker(false)}>
        <View style={styles.customCalendarOverlay}>
          <View style={styles.customCalendarCard}>
            <View style={styles.customCalendarHeader}>
              <Text style={styles.modalTitle}>Chọn ngày tiêm</Text>
              <TouchableOpacity onPress={() => setShowCustomDatePicker(false)}><Text style={styles.modalClose}>✕</Text></TouchableOpacity>
            </View>
            <CalendarPicker
              value={customAdministeredDate || undefined}
              locale="vi"
              onDateChange={(date) => {
                if (date > new Date().toISOString().slice(0, 10)) {
                  Alert.alert('Ngày không hợp lệ', 'Ngày tiêm thực tế không thể ở tương lai.');
                  return;
                }
                setCustomAdministeredDate(date);
                setCustomScheduledDate(date);
                setShowCustomDatePicker(false);
              }}
            />
          </View>
        </View>
      </Modal>
    </View>
  );

};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingBottom: 32 },
  loadingBox: {
    flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 60,
  },
  loadingText: {
    fontSize: 13, color: '#64748B', marginTop: 10,
  },

  // Disclaimer
  disclaimerBanner: {
    backgroundColor: '#EFF6FF',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  disclaimerText: {
    fontSize: 11, color: '#1D4ED8', lineHeight: 16,
  },

  // Empty state
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginVertical: 16,
  },
  emptyIcon: { fontSize: 48, marginBottom: 10 },
  emptyTitle: {
    fontSize: 16, fontWeight: '700', color: '#1E293B', marginBottom: 6, textAlign: 'center',
  },
  emptyDesc: {
    fontSize: 13, color: '#64748B', textAlign: 'center', lineHeight: 18, marginBottom: 18,
  },
  btnGenerateLarge: {
    backgroundColor: '#0D9488', paddingHorizontal: 20, paddingVertical: 12,
    borderRadius: 12, alignItems: 'center',
  },
  btnGenerateLargeText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },

  overviewTitle: {
    fontSize: 15, fontWeight: '700', color: '#0F172A', marginBottom: 12,
  },

  diseaseCard: {
    backgroundColor: '#FFFFFF', borderRadius: 12, padding: 14, marginBottom: 9,
    borderWidth: 1, borderColor: '#E2E8F0',
  },
  diseaseCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  diseaseCardName: { flex: 1, fontSize: 14, fontWeight: '700', color: '#0F172A' },
  diseaseProgress: { fontSize: 14, fontWeight: '800', color: '#0D9488' },
  diseaseAge: { marginTop: 7, fontSize: 12, color: '#64748B', lineHeight: 18 },
  customDateField: { minHeight: 42, paddingHorizontal: 12, borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#F8FAFC' },
  customDateValue: { fontSize: 13, color: '#0F172A', fontWeight: '600' },
  customDatePlaceholder: { fontSize: 13, color: '#94A3B8' },
  customDateIcon: { fontSize: 18, color: '#0D9488' },
  customCalendarOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  customCalendarCard: { padding: 16, backgroundColor: '#FFFFFF', borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  customCalendarHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },

  btnAddCustom: {
    backgroundColor: '#F0FDF4',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderStyle: 'dashed',
  },
  btnAddCustomText: { fontSize: 13, fontWeight: '600', color: '#15803D' },

  // Section headers
  section: { marginBottom: 16 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionDot: {
    width: 8, height: 8, borderRadius: 4, marginRight: 8,
  },
  sectionTitle: {
    fontSize: 13, fontWeight: '700', flex: 1,
  },
  sectionCollapseIcon: {
    fontSize: 12, color: '#94A3B8', marginLeft: 6,
  },

  // Vaccine Card
  vaccineCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardDone: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
  cardOverdue: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },

  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  cardTitleWrap: { flex: 1, marginRight: 8 },
  vaccineName: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  diseasePrevented: { fontSize: 11, color: '#0D9488', marginTop: 2, fontWeight: '500' },

  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeDone: { backgroundColor: '#DCFCE7' },
  badgeDoneText: { color: '#15803D', fontSize: 10, fontWeight: '700' },
  badgeOverdue: { backgroundColor: '#FEE2E2' },
  badgeOverdueText: { color: '#B91C1C', fontSize: 10, fontWeight: '700' },
  badgeUpcoming: { backgroundColor: '#E0F2FE' },
  badgeUpcomingText: { color: '#0369A1', fontSize: 10, fontWeight: '700' },
  statusBadgeText: { fontSize: 10, fontWeight: '700' },

  detailsRow: { gap: 2, marginBottom: 6 },
  detailText: { fontSize: 11, color: '#64748B' },
  boldText: { fontWeight: '700', color: '#1E293B' },

  administeredBox: {
    marginTop: 6, padding: 8,
    backgroundColor: '#FFFFFF', borderRadius: 8,
    borderWidth: 1, borderColor: '#DCFCE7', gap: 2,
  },
  administeredText: { fontSize: 11, color: '#15803D' },
  reactionText: { fontSize: 10, color: '#64748B', fontStyle: 'italic' },

  btnAction: {
    marginTop: 8, paddingVertical: 7, paddingHorizontal: 12,
    borderRadius: 8, alignSelf: 'flex-end',
  },
  btnActionRecord: { backgroundColor: '#0D9488' },
  btnActionEdit: { backgroundColor: '#F1F5F9' },
  btnActionText: { fontSize: 12, fontWeight: '700' },
  btnActionTextRecord: { color: '#FFFFFF' },
  btnActionTextEdit: { color: '#475569' },

  // Modal
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24,
    maxHeight: '92%', paddingBottom: 8,
  },
  modalHeader: {
    flexDirection: 'row', alignItems: 'flex-start',
    padding: 16, borderBottomWidth: 1, borderBottomColor: '#F1F5F9',
  },
  modalTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  modalSubtitle: { fontSize: 12, color: '#64748B', marginTop: 2 },
  modalCloseBtn: { padding: 4, marginLeft: 8 },
  modalClose: { fontSize: 18, color: '#64748B' },
  modalScroll: { maxHeight: 380, paddingHorizontal: 16, paddingTop: 4 },

  fieldLabel: {
    fontSize: 12, fontWeight: '600', color: '#334155', marginBottom: 4, marginTop: 12,
  },
  readOnlyText: {
    fontSize: 13, color: '#0D9488', fontWeight: '700', marginBottom: 4,
  },
  input: {
    backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9,
    fontSize: 13, color: '#0F172A',
  },

  modalFooter: {
    flexDirection: 'row', gap: 10, padding: 16,
    borderTopWidth: 1, borderTopColor: '#F1F5F9',
  },
  btnCancel: {
    flex: 1, paddingVertical: 12, borderRadius: 12,
    backgroundColor: '#F1F5F9', alignItems: 'center',
  },
  btnCancelText: { fontSize: 13, fontWeight: '600', color: '#64748B' },
  btnConfirm: {
    flex: 2, paddingVertical: 12, borderRadius: 12,
    backgroundColor: '#0D9488', alignItems: 'center',
  },
  btnConfirmText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
});
