import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CalendarPicker } from '../../components/common/CalendarPicker';
import { vaccineService, VaccineDiseaseInfo } from '../../api/vaccine.service';
import { VaccineScheduleItem, RootStackParamList } from '../../types';
import { normalizeVaccineDiseaseName } from './normalizeVaccineDiseaseName';

type Props = NativeStackScreenProps<RootStackParamList, 'VaccineDiseaseDetails'>;

const getDateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatDate = (value: string) => {
  const [year, month, day] = value.slice(0, 10).split('-');
  return year && month && day ? `${day}/${month}/${year}` : value;
};

const getDiseaseMatchKeys = (value: string): string[] => {
  const cleaned = (value || '').replace(/\([^)]*\)/g, '').trim();
  if (!cleaned) return [];

  const candidates = [cleaned, cleaned.replace(/^vắc\s*xin\s+/i, ''), cleaned.replace(/^bệnh\s+do\s+/i, '')];
  const normalized = candidates
    .map((item) => normalizeVaccineDiseaseName(item))
    .filter(Boolean);

  return [...new Set(normalized)];
};

const matchesSelectedDisease = (item: VaccineScheduleItem, selectedDiseaseName: string) => {
  const selectedKey = normalizeVaccineDiseaseName(selectedDiseaseName);
  const itemKeys = [
    item.disease_prevented,
    item.vaccine_name,
    item.dose_name,
  ].flatMap((value) => getDiseaseMatchKeys(value || ''));

  if (!selectedKey || itemKeys.length === 0) return false;

  return itemKeys.includes(selectedKey) || itemKeys.some((key) => key.includes(selectedKey) || selectedKey.includes(key));
};

const ageLabel = (item: VaccineScheduleItem) => {
  const value = item.target_age_group || '';
  if (/sơ sinh/i.test(value)) return 'Sơ sinh';
  const match = value.match(/(?:từ|trên|dưới)\s+\d+\s*(?:(?:đến|[–-])\s*(?:dưới\s+)?\d+\s*)?(?:tuần|tháng|tuổi)|\d+\s*(?:(?:đến|[–-])\s*(?:dưới\s+)?\d+\s*)?(?:tuần|tháng|tuổi)/i);
  if (match) return match[0].replace(/\s+/g, ' ').trim();
  const months = item.target_age_months;
  if (months === undefined) return 'Theo lịch bác sĩ';
  if (months === 0) return 'Sơ sinh';
  if (months < 12) return `${months} tháng`;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return rest ? `${years} tuổi ${rest} tháng` : `${years} tuổi`;
};

export const VaccineDiseaseDetailsScreen: React.FC<Props> = ({ route, navigation }) => {
  const { memberId, memberName, diseaseName, canEdit } = route.params;
  const [diseaseInfo, setDiseaseInfo] = useState<VaccineDiseaseInfo | null>(null);
  const [items, setItems] = useState<VaccineScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<VaccineScheduleItem | null>(null);
  const [administeredDate, setAdministeredDate] = useState('');
  const [location, setLocation] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [showCalendar, setShowCalendar] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadSchedule = useCallback(async () => {
    setLoading(true);
    try {
      const response = await vaccineService.getMemberSchedule(memberId);
      const filtered = response.vaccines.filter((item) => matchesSelectedDisease(item, diseaseName));
      setItems(filtered.sort((a, b) => Number(a.dose_order) - Number(b.dose_order) || a.scheduled_date.localeCompare(b.scheduled_date)));
    } catch (error: any) {
      Alert.alert('Lỗi', error?.response?.data?.message || 'Không thể tải chi tiết lịch tiêm.');
    } finally {
      setLoading(false);
    }
  }, [diseaseName, memberId]);

  useEffect(() => {
    vaccineService.getDiseaseInfo().then((diseases) => {
      const key = normalizeVaccineDiseaseName(diseaseName);
      setDiseaseInfo(diseases.find((item) => normalizeVaccineDiseaseName(item.disease_key) === key) || null);
    }).catch(() => setDiseaseInfo(null));
  }, [diseaseName]);

  useEffect(() => { loadSchedule(); }, [loadSchedule]);

  const progress = useMemo(() => {
    const byDose = new Map<number, VaccineScheduleItem[]>();
    items.forEach((item) => {
      const dose = Number(item.dose_order) || 1;
      byDose.set(dose, [...(byDose.get(dose) || []), item]);
    });
    return {
      complete: [...byDose.values()].filter((doseItems) => doseItems.some((item) => item.status === 'completed')).length,
      total: Math.max(0, ...byDose.keys()),
    };
  }, [items]);

  const startRecording = (item: VaccineScheduleItem) => {
    setSelected(item);
    setAdministeredDate(item.administered_date || '');
    setLocation(item.administered_location || '');
    setBatchNumber(item.batch_number || '');
    setNotes(item.notes || '');
  };

  const saveRecord = async () => {
    if (!selected || !administeredDate) {
      Alert.alert('Thiếu thông tin', 'Vui lòng chọn ngày tiêm thực tế.');
      return;
    }
    setSaving(true);
    try {
      await vaccineService.recordShot(selected.id, {
        administeredDate,
        administeredLocation: location || undefined,
        batchNumber: batchNumber || undefined,
        notes: notes || undefined,
        status: 'completed',
      });
      setSelected(null);
      await loadSchedule();
      Alert.alert('Đã lưu', 'Thông tin mũi tiêm đã được cập nhật.');
    } catch (error: any) {
      Alert.alert('Lỗi', error?.response?.data?.message || 'Không thể lưu thông tin mũi tiêm.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color="#0D9488" /></View>;
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => selected ? setSelected(null) : navigation.goBack()}>
          <Text style={styles.backText}>‹</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>{selected ? diseaseName : `Chi tiết: ${diseaseName}`}</Text>
          <Text style={styles.headerSub}>{memberName} • {progress.complete}/{progress.total} mũi</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>Thông tin cơ bản về bệnh</Text>
          {diseaseInfo ? <>
          <Text style={styles.infoText}>{diseaseInfo.summary}</Text>
          <Text style={styles.infoLabel}>Tác nhân gây bệnh</Text>
          <Text style={styles.infoText}>{diseaseInfo.causative_agent || 'Chưa cập nhật'}</Text>
          {diseaseInfo.strain_details ? <>
            <Text style={styles.infoLabel}>Các chủng vi-rút</Text>
            <Text style={styles.infoText}>{diseaseInfo.strain_details}</Text>
          </> : null}
          <Text style={styles.infoLabel}>Độ tuổi khuyến nghị</Text>
          <Text style={styles.infoText}>{diseaseInfo.recommended_age || 'Tùy vắc-xin và hướng dẫn của cơ sở tiêm.'}</Text>
          {!!diseaseInfo.catalog_templates?.length && <>
            <Text style={styles.infoLabel}>Các mốc trong danh mục lịch chuẩn</Text>
            {diseaseInfo.catalog_templates.map((template) => (
              <Text key={template.id} style={styles.infoText}>
                {template.vaccine_label}: mũi {template.dose_order}/{template.dose_count} — {template.dose_name}; {template.target_age_group} ({template.route === 'oral' ? 'uống' : template.route === 'nasal' ? 'xịt mũi' : 'tiêm'}){template.is_active ? '' : ' • tham khảo, không tự tạo lịch'}
              </Text>
            ))}
          </>}
          <Text style={styles.infoLabel}>Lịch và lưu ý về vắc-xin</Text>
          <Text style={styles.infoText}>{diseaseInfo.vaccine_schedule_detail || 'Hãy xác nhận phác đồ với cơ sở tiêm chủng.'}</Text>
          <Text style={styles.infoLabel}>Lây truyền</Text>
          <Text style={styles.infoText}>{diseaseInfo.transmission}</Text>
          <Text style={styles.infoLabel}>Vì sao cần phòng bệnh</Text>
          <Text style={styles.infoText}>{diseaseInfo.concern}</Text>
          <TouchableOpacity disabled={!diseaseInfo.source_url} onPress={() => diseaseInfo.source_url && Linking.openURL(diseaseInfo.source_url)}>
            <Text style={styles.sourceText}>{diseaseInfo.source_url ? 'Mở nguồn tham khảo (WHO)' : 'Nguồn tham khảo: Tổ chức Y tế Thế giới (WHO)'}</Text>
          </TouchableOpacity>
          </> : <Text style={styles.infoText}>Chưa có thông tin mô tả cho bệnh này.</Text>}
        </View>

        {selected ? (
          <>
          <View style={styles.detailCard}>
            <Text style={styles.doseTitle}>Mũi {selected.dose_order}</Text>
            <Text style={styles.detailLine}>Tên mũi/vắc-xin: {selected.dose_name || selected.vaccine_name}</Text>
            <Text style={styles.detailLine}>Loại vắc-xin: {selected.vaccine_name}</Text>
            <Text style={styles.detailLine}>Độ tuổi: {ageLabel(selected)}</Text>
            {selected.target_age_group ? <Text style={styles.detailLine}>Ghi chú phác đồ: {selected.target_age_group}</Text> : null}
            <Text style={styles.detailLine}>Ngày khuyến nghị: {formatDate(selected.scheduled_date)}</Text>
            <Text style={styles.detailLine}>Trạng thái: {selected.status === 'completed' ? 'Đã tiêm' : 'Chưa tiêm'}</Text>
          </View>

          {canEdit && (
            <View style={styles.formCard}>
              <Text style={styles.fieldLabel}>Ngày tiêm thực tế</Text>
              <TouchableOpacity style={styles.dateField} onPress={() => setShowCalendar(true)}>
                <Text style={administeredDate ? styles.dateValue : styles.datePlaceholder}>
                  {administeredDate || 'Chọn ngày tiêm'}
                </Text>
                <Text style={styles.calendarIcon}>▦</Text>
              </TouchableOpacity>
              <Text style={styles.fieldLabel}>Cơ sở tiêm chủng</Text>
              <TextInput style={styles.input} value={location} onChangeText={setLocation} placeholder="Tên cơ sở tiêm" />
              <Text style={styles.fieldLabel}>Số lô (không bắt buộc)</Text>
              <TextInput style={styles.input} value={batchNumber} onChangeText={setBatchNumber} placeholder="Số lô trên nhãn" />
              <Text style={styles.fieldLabel}>Ghi chú (không bắt buộc)</Text>
              <TextInput style={[styles.input, styles.notesInput]} value={notes} onChangeText={setNotes} placeholder="Ghi chú thêm" multiline />
              <TouchableOpacity style={[styles.saveButton, saving && styles.disabled]} onPress={saveRecord} disabled={saving}>
                {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.saveButtonText}>{selected.status === 'completed' ? 'Cập nhật mũi tiêm' : 'Lưu mũi đã tiêm'}</Text>}
              </TouchableOpacity>
            </View>
          )}
          </>
      ) : (
          <>
            {items.length === 0 ? <View style={styles.detailCard}>
            <Text style={styles.infoText}>Chưa có mũi tiêm nào trong lịch của hồ sơ được liên kết với mục này. Hãy trao đổi với cơ sở tiêm để xác nhận có cần thêm lịch riêng hay không.</Text>
          </View> : items.map((item) => (
            <TouchableOpacity key={item.id} style={styles.doseRow} onPress={() => startRecording(item)}>
              <View style={{ flex: 1 }}>
                <Text style={styles.doseTitle}>
                  Mũi {item.dose_order}
                  {item.dose_name && !/mũi\s*\d+/i.test(item.dose_name) ? ` (${item.dose_name.replace(/\((.*?)\)/, '$1')})` : ''}
                </Text>
                <Text style={styles.detailLine}>Độ tuổi tiêm: {ageLabel(item)}</Text>
                <Text style={styles.detailLine}>
                  {item.status === 'completed' ? 'Đã tiêm: ' : 'Khuyến nghị: '}
                  {formatDate(item.status === 'completed' && item.administered_date ? item.administered_date : item.scheduled_date)}
                </Text>
              </View>
              <Text style={[styles.doseStatus, item.status === 'completed' && styles.done]}>
                {item.status === 'completed' ? '✓ Đã tiêm' : 'Chưa tiêm'}
              </Text>
              <Text style={styles.chevron}>›</Text>
            </TouchableOpacity>
            ))}
          </>
      )}
      </ScrollView>

      <Modal visible={showCalendar} transparent animationType="slide" onRequestClose={() => setShowCalendar(false)}>
        <TouchableOpacity
          style={styles.calendarOverlay}
          activeOpacity={1}
          onPress={() => setShowCalendar(false)}
        >
          <TouchableWithoutFeedback>
            <View style={styles.calendarCard}>
              <View style={styles.calendarHeader}>
                <Text style={styles.calendarTitle}>Chọn ngày tiêm</Text>
                <TouchableOpacity onPress={() => setShowCalendar(false)}><Text style={styles.closeText}>✕</Text></TouchableOpacity>
              </View>
              <CalendarPicker
                value={administeredDate || getDateKey(new Date())}
                maxDate={getDateKey(new Date())}
                locale="vi"
                onDateChange={(date) => {
                  if (date > getDateKey(new Date())) {
                    Alert.alert('Ngày không hợp lệ', 'Ngày tiêm thực tế không thể ở tương lai.');
                    return;
                  }
                  setAdministeredDate(date);
                  setShowCalendar(false);
                }}
              />
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F8FAFC' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  backButton: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F1F5F9' },
  backText: { fontSize: 28, lineHeight: 30, color: '#334155' },
  headerTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  headerSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  content: { padding: 16, paddingBottom: 32 },
  infoCard: { marginBottom: 12, padding: 14, borderRadius: 12, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE' },
  infoTitle: { fontSize: 14, fontWeight: '800', color: '#1E3A8A', marginBottom: 7 },
  infoLabel: { fontSize: 11, fontWeight: '800', color: '#334155', marginTop: 8, marginBottom: 2 },
  infoText: { fontSize: 12, lineHeight: 18, color: '#334155' },
  sourceText: { fontSize: 10, color: '#64748B', marginTop: 9, fontStyle: 'italic' },
  doseRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, marginBottom: 9, backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0' },
  doseTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  detailLine: { fontSize: 12, color: '#64748B', marginTop: 5 },
  doseStatus: { fontSize: 11, fontWeight: '700', color: '#B45309' },
  done: { color: '#15803D' },
  chevron: { fontSize: 22, color: '#94A3B8' },
  detailCard: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: '#E2E8F0', marginBottom: 12 },
  formCard: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: '#E2E8F0' },
  fieldLabel: { fontSize: 12, color: '#334155', fontWeight: '700', marginTop: 12, marginBottom: 6 },
  dateField: { minHeight: 46, paddingHorizontal: 12, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dateValue: { fontSize: 14, color: '#0F172A', fontWeight: '600' },
  datePlaceholder: { fontSize: 14, color: '#94A3B8' },
  calendarIcon: { fontSize: 18, color: '#0D9488' },
  input: { minHeight: 44, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10, paddingHorizontal: 12, color: '#0F172A' },
  notesInput: { minHeight: 72, paddingTop: 10, textAlignVertical: 'top' },
  saveButton: { marginTop: 18, minHeight: 46, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0D9488', borderRadius: 10 },
  saveButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  disabled: { opacity: 0.6 },
  calendarOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  calendarCard: { padding: 16, backgroundColor: '#FFFFFF', borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  calendarHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  calendarTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  closeText: { fontSize: 20, color: '#64748B', padding: 4 },
});
