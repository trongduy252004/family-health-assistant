import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TouchableWithoutFeedback,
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

import { vaccineService, VaccineDiseaseInfo } from '../../api/vaccine.service';
import { familyService } from '../../api/family.service';
import { VaccineScheduleItem } from '../../types';
import { BirthDateInputModal } from './BirthDateInputModal';
import { CalendarPicker } from '../../components/common/CalendarPicker';
import { requestLocalNotificationPermission, syncVaccineReminders } from '../../utils/notifications';

interface VaccineScheduleViewProps {
  memberId: string;
  memberName: string;
  canEdit?: boolean;
}

// Helper format date DD/MM/YYYY
const formatVNDate = (value?: string): string => {
  if (!value) return '';
  const clean = value.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return value;
};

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
    'viêm gan b': 'Viêm gan siêu vi B',
    'viêm gan a': 'Viêm gan siêu vi A',
    'hib': 'Bệnh do vi khuẩn Haemophilus influenzae type b (Hib)',
    'bệnh do hib': 'Bệnh do vi khuẩn Haemophilus influenzae type b (Hib)',
    'bệnh do phế cầu': 'Bệnh do vi khuẩn phế cầu',
    'bệnh do hpv': 'Nhiễm vi rút papilloma ở người (HPV)',
    'sởi': 'Bệnh sởi',
    'bại liệt': 'Bệnh bại liệt (Polio)',
    'bạch hầu': 'Bạch hầu - Ho gà - Uốn ván',
    'uốn ván': 'Bạch hầu - Ho gà - Uốn ván',
    'ho gà': 'Bạch hầu - Ho gà - Uốn ván',
    'cúm': 'Cúm mùa',
    'thủy đậu': 'Bệnh thủy đậu (Trái rạ)',
    'viêm não nhật bản': 'Viêm não Nhật Bản',
    'quai bị': 'Sởi - Quai bị - Rubella',
    'rubella': 'Sởi - Quai bị - Rubella',
    'zona': 'Bệnh zona thần kinh',
    'dại': 'Bệnh dại',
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

// Helper thông tin phác đồ chuẩn & khoảng cách giữa các mũi
function getStandardScheduleInfo(diseaseName: string, totalDoses: number): {
  doseCountText: string;
  intervalText: string;
} {
  const norm = diseaseName.toLowerCase();
  if (norm.includes('lao')) {
    return {
      doseCountText: 'Phác đồ 1 mũi duy nhất',
      intervalText: 'Tiêm càng sớm càng tốt trong vòng 30 ngày đầu sau sinh.',
    };
  }
  if (norm.includes('viêm gan b')) {
    return {
      doseCountText: `Phác đồ chuẩn ${totalDoses || 4} mũi`,
      intervalText: 'Mũi sơ sinh (trong 24h đầu) ➔ Mũi 2 (cách 1 tháng) ➔ Mũi 3 (cách 1 tháng) ➔ Mũi nhắc (cách 6-12 tháng).',
    };
  }
  if (norm.includes('phế cầu')) {
    return {
      doseCountText: `Phác đồ chuẩn ${totalDoses || 4} mũi (3 mũi cơ bản + 1 mũi nhắc)`,
      intervalText: 'Mũi 1, 2, 3 cách nhau tối thiểu 1 tháng. Mũi nhắc lại cách mũi 3 tối thiểu 6 tháng.',
    };
  }
  if (norm.includes('rota')) {
    return {
      doseCountText: `Phác đồ ${totalDoses || 2} - 3 liều uống`,
      intervalText: 'Liều 1 lúc 6 tuần tuổi. Liều 2 cách liều 1 tối thiểu 4 tuần. Hoàn thành trước 6-8 tháng tuổi.',
    };
  }
  if (norm.includes('sởi') || norm.includes('quai bị') || norm.includes('rubella')) {
    return {
      doseCountText: `Phác đồ chuẩn ${totalDoses || 2} mũi`,
      intervalText: 'Mũi 1 lúc 9-12 tháng tuổi. Mũi 2 cách mũi 1 tối thiểu 1-3 tháng (hoặc lúc 4-6 tuổi).',
    };
  }
  if (norm.includes('viêm não')) {
    return {
      doseCountText: `Phác đồ chuẩn ${totalDoses || 3} mũi`,
      intervalText: 'Mũi 1 lúc 1 tuổi ➔ Mũi 2 (cách 1-2 tuần) ➔ Mũi 3 (cách 1 năm sau mũi 2).',
    };
  }
  if (norm.includes('thủy đậu')) {
    return {
      doseCountText: `Phác đồ chuẩn ${totalDoses || 2} mũi`,
      intervalText: 'Mũi 1 từ 9 tháng hoặc 12 tháng ➔ Mũi 2 cách mũi 1 tối thiểu 1-3 tháng.',
    };
  }
  if (norm.includes('hpv')) {
    return {
      doseCountText: `Phác đồ chuẩn ${totalDoses || 3} mũi (0-2-6 tháng)`,
      intervalText: 'Mũi 1: Lần đầu ➔ Mũi 2: Cách 1-2 tháng ➔ Mũi 3: Cách mũi 2 là 4 tháng.',
    };
  }
  if (norm.includes('cúm')) {
    return {
      doseCountText: 'Tiêm nhắc định kỳ 1 mũi mỗi năm',
      intervalText: 'Tiêm nhắc hàng năm trước mùa đông xuân hoặc trước khi dịch hô hấp bùng phát.',
    };
  }
  if (norm.includes('uốn ván') || norm.includes('bạch hầu') || norm.includes('ho gà')) {
    return {
      doseCountText: `Phác đồ cơ bản ${totalDoses || 3} mũi`,
      intervalText: 'Các mũi cơ bản cách nhau tối thiểu 1 tháng. Nhắc lại lúc 4-6 tuổi và mỗi 10 năm/lần.',
    };
  }
  return {
    doseCountText: `Phác đồ chuẩn ${totalDoses || 1} mũi`,
    intervalText: 'Khoảng cách giữa các mũi liên tiếp tối thiểu từ 1 đến 6 tháng theo phác đồ chỉ định của bác sĩ.',
  };
}

const AGE_FILTER_TABS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'infant', label: '0 - 12 tháng' },
  { id: 'toddler', label: '1 - 6 tuổi' },
  { id: 'teen', label: '7 - 18 tuổi' },
  { id: 'adult', label: '19 - 49 tuổi' },
  { id: 'senior', label: '≥ 50 tuổi' },
];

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
  const [diseaseInfoMap, setDiseaseInfoMap] = useState<Record<string, VaccineDiseaseInfo>>({});

  // Filter & Accordion states
  const [selectedAgeTab, setSelectedAgeTab] = useState<string>('all');
  const [expandedDisease, setExpandedDisease] = useState<string | null>(null);
  const [expandedInfo, setExpandedInfo] = useState<Record<string, boolean>>({});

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

  // Load disease metadata from backend
  useEffect(() => {
    vaccineService.getDiseaseInfo().then((diseases) => {
      const map: Record<string, VaccineDiseaseInfo> = {};
      diseases.forEach((d) => {
        map[d.disease_key] = d;
        map[d.disease_key.toLowerCase()] = d;
      });
      setDiseaseInfoMap(map);
    }).catch(() => {});
  }, []);

  // Deduplicate doses within the same disease to avoid duplicate dose 1 or conflicting brands
  const deduplicateDiseaseDoses = useCallback((items: VaccineScheduleItem[]) => {
    const normalized = items.map((it) => {
      const isBirth =
        (it.dose_name && /sơ sinh/i.test(it.dose_name)) ||
        (it.target_age_group && /sơ sinh/i.test(it.target_age_group)) ||
        (it.vaccine_name && /sơ sinh/i.test(it.vaccine_name));
      return {
        ...it,
        isBirthDose: Boolean(isBirth),
        effectiveDoseOrder: isBirth ? 0 : (Number(it.dose_order) || 1),
      };
    });

    const byOrder = new Map<number, typeof normalized>();
    normalized.forEach((it) => {
      const ord = it.effectiveDoseOrder;
      if (!byOrder.has(ord)) byOrder.set(ord, []);
      byOrder.get(ord)!.push(it);
    });

    const deduped: typeof normalized = [];
    const sortedOrders = [...byOrder.keys()].sort((a, b) => a - b);

    for (const ord of sortedOrders) {
      const candidates = byOrder.get(ord)!;
      // 1. If any candidate is completed, pick that one
      const completedCandidate = candidates.find((c) => c.status === 'completed');
      if (completedCandidate) {
        deduped.push(completedCandidate);
        continue;
      }

      // 2. Otherwise pick standard non-alternative
      const standardCandidate = candidates.find(
        (c) =>
          !(c.target_age_group || '').toLowerCase().includes('dịch vụ') &&
          !(c.target_age_group || '').toLowerCase().includes('thay thế')
      );
      if (standardCandidate) {
        deduped.push(standardCandidate);
      } else {
        deduped.push(candidates[0]);
      }
    }

    return deduped;
  }, []);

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
      const dedupedItems = deduplicateDiseaseDoses(group.items);
      const completed = dedupedItems.filter((item) => item.status === 'completed').length;
      const total = dedupedItems.length;
      const ages = [...new Set(dedupedItems.map((item) => getAgeOnlyLabel(item.target_age_group, item.target_age_months)))];
      return { ...group, completed, total, ages, items: dedupedItems };
    }).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [schedules, deduplicateDiseaseDoses]);

  // Filter cards by selected age tab
  const filteredCards = useMemo(() => {
    if (selectedAgeTab === 'all') return diseaseCards;
    return diseaseCards.filter((card) => {
      return card.items.some((item) => {
        const months = item.target_age_months ?? -1;
        const group = (item.target_age_group || '').toLowerCase();
        if (selectedAgeTab === 'infant') {
          return months <= 12 || group.includes('sơ sinh') || group.includes('tháng') || group.includes('dưới 1 tuổi');
        }
        if (selectedAgeTab === 'toddler') {
          return (months > 12 && months <= 72) || group.includes('1 tuổi') || group.includes('2 tuổi') || group.includes('3 tuổi') || group.includes('4 tuổi') || group.includes('5 tuổi') || group.includes('6 tuổi');
        }
        if (selectedAgeTab === 'teen') {
          return (months > 72 && months <= 216) || group.includes('7 tuổi') || group.includes('9 tuổi') || group.includes('12 tuổi') || group.includes('vị thành niên');
        }
        if (selectedAgeTab === 'adult') {
          return months > 216 || group.includes('người lớn') || group.includes('trưởng thành') || group.includes('thai');
        }
        if (selectedAgeTab === 'senior') {
          return group.includes('người cao tuổi') || group.includes('50') || group.includes('60') || group.includes('già');
        }
        return true;
      });
    });
  }, [diseaseCards, selectedAgeTab]);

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
      await familyService.updateMemberBirthDate(memberId, memberName, birthDate);
      await requestLocalNotificationPermission();
      await vaccineService.generateSchedule(memberId, birthDate);
      setNeedsBirthDate(false);
      await fetchVaccines();
      showAppAlert('Thành công', `Đã tạo hồ sơ tiêm chủng cho ${memberName}!`);
    } catch (e: any) {
      const msg = e?.response?.data?.message || e?.message || 'Không thể tạo lịch tiêm chủng.';
      showAppAlert('Lỗi', msg);
      throw e;
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleComplete = async (item: VaccineScheduleItem) => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      await vaccineService.recordShot(item.id, {
        administeredDate: today,
        status: 'completed',
        notes: item.notes || 'Đã tiêm chủng đầy đủ',
      });
      showAppAlert('Thành công', `Đã ghi nhận hoàn thành ${item.dose_name || item.vaccine_name}!`);
      await fetchVaccines();
    } catch (e: any) {
      showAppAlert('Lỗi', e?.response?.data?.message || 'Không thể cập nhật trạng thái mũi tiêm.');
    }
  };

  const handleUndoComplete = async (item: VaccineScheduleItem) => {
    try {
      await vaccineService.recordShot(item.id, {
        administeredDate: item.scheduled_date,
        status: 'upcoming',
        notes: 'Chưa tiêm',
      });
      showAppAlert('Đã cập nhật', `Đã chuyển mũi ${item.dose_name || item.vaccine_name} về trạng thái chưa tiêm.`);
      await fetchVaccines();
    } catch (e: any) {
      showAppAlert('Lỗi', 'Không thể cập nhật.');
    }
  };

  const handleSkipDose = async (item: VaccineScheduleItem) => {
    try {
      await vaccineService.recordShot(item.id, {
        administeredDate: item.scheduled_date,
        status: 'upcoming',
        notes: 'Đã bỏ qua mũi này theo tư vấn bác sĩ',
      });
      showAppAlert('Đã ghi nhận', `Đã đánh dấu bỏ qua mũi ${item.dose_name || item.vaccine_name}.`);
      await fetchVaccines();
    } catch (e: any) {
      showAppAlert('Lỗi', 'Không thể cập nhật.');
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
      Alert.alert(
        'Thành công',
        'Đã thêm mũi tiêm vào sổ theo dõi của tất cả thành viên trong gia đình! Mỗi người có thể chủ động cập nhật đã tiêm hoặc bỏ qua.'
      );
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

  const getDiseaseInfoForCard = (name: string): VaccineDiseaseInfo | undefined => {
    const norm = name.toLowerCase();
    for (const key of Object.keys(diseaseInfoMap)) {
      if (norm.includes(key) || key.includes(norm)) {
        return diseaseInfoMap[key];
      }
    }
    return undefined;
  };

  const totalCount = schedules.length;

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
      {/* Modal xác nhận ngày sinh */}
      <BirthDateInputModal
        visible={needsBirthDate}
        memberName={memberName}
        initialBirthDate={suggestedBirthDate}
        onConfirm={handleBirthDateConfirm}
        onCancel={() => setNeedsBirthDate(false)}
      />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* BANNER NGUỒN GỐC DỮ LIỆU CHUẨN Y KHOA */}
        <View style={styles.sourceBanner}>
          <View style={styles.sourceBannerHeader}>
            <Text style={styles.sourceBannerIcon}>🏛️</Text>
            <Text style={styles.sourceBannerTitle}>Nguồn dữ liệu tiêm chủng chuẩn quốc gia & quốc tế</Text>
          </View>
          <Text style={styles.sourceBannerDesc}>
            • <Text style={{ fontWeight: '700' }}>Bộ Y tế Việt Nam:</Text> Thông tư 52/2025/TT-BYT & QĐ 1575/QĐ-BYT về Tiêm chủng mở rộng (TCMR) quốc gia.{'\n'}
            • <Text style={{ fontWeight: '700' }}>Tổ chức Y tế Thế giới (WHO) & CDC Hoa Kỳ:</Text> Khuyến nghị phác đồ tiêm chủng suốt vòng đời.{'\n'}
            • <Text style={{ fontWeight: '700' }}>Hệ thống Tiêm chủng VNVC & Viện Vệ sinh Dịch tễ TW:</Text> Phác đồ vắc xin dịch vụ theo từng nhóm tuổi.
          </Text>
        </View>

        {/* BỘ LỌC ĐỘ TUỔI */}
        <View style={styles.ageFilterWrapper}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.ageFilterScroll}>
            {AGE_FILTER_TABS.map((tab) => {
              const isActive = selectedAgeTab === tab.id;
              return (
                <TouchableOpacity
                  key={tab.id}
                  style={[styles.ageTabChip, isActive && styles.ageTabChipActive]}
                  onPress={() => setSelectedAgeTab(tab.id)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.ageTabChipText, isActive && styles.ageTabChipTextActive]}>
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* KHI CHƯA CÓ LỊCH */}
        {!needsBirthDate && totalCount === 0 && (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyIcon}>💉</Text>
            <Text style={styles.emptyTitle}>Chưa có lịch tiêm chủng</Text>
            <Text style={styles.emptyDesc}>
              Xác nhận ngày sinh của {memberName} để tạo lịch dự kiến theo chuẩn Tiêm chủng mở rộng Việt Nam.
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

        {/* DANH SÁCH CÁC BỆNH TIÊM PHÒNG (ACCORDION COLLAPSIBLE) */}
        {totalCount > 0 && (
          <>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.overviewTitle}>Lịch tiêm chủng: {memberName}</Text>
              <Text style={styles.overviewCountBadge}>{filteredCards.length} bệnh/phác đồ</Text>
            </View>

            {filteredCards.length === 0 ? (
              <View style={styles.noFilterCard}>
                <Text style={styles.noFilterText}>Không có mũi tiêm nào trong nhóm tuổi này.</Text>
              </View>
            ) : (
              filteredCards.map((card) => {
                const isExpanded = expandedDisease === card.name;
                const scheduleInfo = getStandardScheduleInfo(card.name, card.total);
                const info = getDiseaseInfoForCard(card.name);
                const isInfoOpen = Boolean(expandedInfo[card.name]);

                return (
                  <View key={card.name} style={styles.diseaseCardContainer}>
                    {/* Header Card: Tapping toggles accordion */}
                    <TouchableOpacity
                      style={styles.diseaseCardHeader}
                      activeOpacity={0.8}
                      onPress={() => setExpandedDisease(isExpanded ? null : card.name)}
                    >
                      <View style={styles.diseaseCardTop}>
                        <View style={styles.diseaseNameWrap}>
                          <Text style={styles.diseaseCardName}>{card.name}</Text>
                          <Text style={styles.diseaseAge}>Độ tuổi: {card.ages.join(', ')}</Text>
                        </View>
                        <View style={styles.diseaseCardMeta}>
                          <View style={[styles.progressPill, card.completed >= card.total && styles.progressPillComplete]}>
                            <Text style={[styles.diseaseProgress, card.completed >= card.total && styles.diseaseProgressComplete]}>
                              {card.completed}/{card.total} mũi
                            </Text>
                          </View>
                          <Text style={styles.expandChevron}>{isExpanded ? '▲' : '▼'}</Text>
                        </View>
                      </View>
                    </TouchableOpacity>

                    {/* Collapsible Content */}
                    {isExpanded && (
                      <View style={styles.accordionBody}>
                        {/* Box Phác đồ chuẩn & Khoảng cách */}
                        <View style={styles.protocolBox}>
                          <View style={styles.protocolHeader}>
                            <Text style={styles.protocolBadge}>PHÁC ĐỒ CHUẨN</Text>
                            <Text style={styles.protocolTitle}>{scheduleInfo.doseCountText}</Text>
                          </View>
                          <Text style={styles.protocolInterval}>
                            ⏱️ <Text style={{ fontWeight: '700' }}>Khoảng cách:</Text> {scheduleInfo.intervalText}
                          </Text>
                        </View>

                        {/* Danh sách từng mũi cụ thể */}
                        <Text style={styles.doseSectionHeading}>📋 Danh sách các mũi tiêm của thành viên:</Text>
                        {card.items.map((item, idx) => {
                          const isDone = item.status === 'completed';
                          return (
                            <View key={item.id || idx} style={[styles.doseItemCard, isDone && styles.doseItemCardDone]}>
                              <View style={styles.doseItemHeader}>
                                <View style={styles.doseItemInfo}>
                                  <Text style={styles.doseItemName}>
                                    {(item as any).isBirthDose || (item.dose_name && /sơ sinh/i.test(item.dose_name))
                                      ? `Liều sơ sinh: ${item.dose_name || item.vaccine_name}`
                                      : `Mũi ${item.dose_order}: ${item.dose_name || item.vaccine_name}`}
                                  </Text>
                                  <Text style={styles.doseItemDate}>
                                    📅 {isDone ? 'Đã tiêm ngày: ' : 'Hẹn tiêm: '}
                                    <Text style={{ fontWeight: '700', color: isDone ? '#15803D' : '#0F172A' }}>
                                      {formatVNDate(isDone ? item.administered_date : item.scheduled_date)}
                                    </Text>
                                  </Text>
                                  {!isDone && (
                                    <Text style={styles.doseItemReminder}>
                                      🔔 Thông báo nhắc trước 1 tuần ({item.advance_alert_days || 7} ngày)
                                    </Text>
                                  )}
                                </View>

                                {/* Action Buttons */}
                                <View style={styles.doseItemActions}>
                                  {isDone ? (
                                    <View style={styles.doneWrap}>
                                      <View style={styles.doneBadge}>
                                        <Text style={styles.doneBadgeText}>✓ Đã hoàn thành</Text>
                                      </View>
                                      {canEdit && (
                                        <TouchableOpacity
                                          style={styles.btnUndo}
                                          onPress={() => handleUndoComplete(item)}
                                        >
                                          <Text style={styles.btnUndoText}>Hoàn tác</Text>
                                        </TouchableOpacity>
                                      )}
                                    </View>
                                  ) : (
                                    <View style={styles.actionBtnRow}>
                                      {canEdit && (
                                        <>
                                          <TouchableOpacity
                                            style={styles.btnCheckDone}
                                            onPress={() => handleToggleComplete(item)}
                                            activeOpacity={0.8}
                                          >
                                            <Text style={styles.btnCheckDoneText}>✓ Đã tiêm</Text>
                                          </TouchableOpacity>
                                          <TouchableOpacity
                                            style={styles.btnSkip}
                                            onPress={() => handleSkipDose(item)}
                                            activeOpacity={0.8}
                                          >
                                            <Text style={styles.btnSkipText}>Bỏ qua</Text>
                                          </TouchableOpacity>
                                        </>
                                      )}
                                    </View>
                                  )}
                                </View>
                              </View>
                            </View>
                          );
                        })}

                        {/* Mục thông tin bệnh xổ xuống chi tiết */}
                        <TouchableOpacity
                          style={styles.btnToggleDiseaseInfo}
                          onPress={() => setExpandedInfo((prev) => ({ ...prev, [card.name]: !prev[card.name] }))}
                          activeOpacity={0.7}
                        >
                          <Text style={styles.btnToggleDiseaseInfoText}>
                            ℹ️ Chi tiết bệnh & lưu ý y khoa {isInfoOpen ? '▲' : '▾'}
                          </Text>
                        </TouchableOpacity>

                        {isInfoOpen && (
                          <View style={styles.diseaseDetailsDropdown}>
                            <Text style={styles.dropdownHeading}>🛡️ Tác nhân gây bệnh & Triệu chứng:</Text>
                            <Text style={styles.dropdownBody}>
                              {info?.causative_agent || info?.summary || 'Bệnh truyền nhiễm nguy hiểm gây ra bởi virus hoặc vi khuẩn, có thể lây lan nhanh trong cộng đồng nếu không có kháng thể.'}
                            </Text>

                            <Text style={styles.dropdownHeading}>⚠️ Biến chứng nguy hiểm:</Text>
                            <Text style={styles.dropdownBody}>
                              {info?.concern || 'Có thể dẫn đến suy hô hấp, tổn thương thần kinh, suy tạng mạn tính hoặc nguy hiểm tính mạng nếu phát hiện muộn.'}
                            </Text>

                            <Text style={styles.dropdownHeading}>🚪 Đường lây truyền:</Text>
                            <Text style={styles.dropdownBody}>
                              {info?.transmission || 'Lây truyền qua đường hô hấp giọt bắn, dịch tiết tiếp xúc gần hoặc qua đường máu, từ mẹ sang con.'}
                            </Text>

                            {info?.vaccine_schedule_detail ? (
                              <>
                                <Text style={styles.dropdownHeading}>📋 Lưu ý tiêm chủng:</Text>
                                <Text style={styles.dropdownBody}>{info.vaccine_schedule_detail}</Text>
                              </>
                            ) : null}
                          </View>
                        )}
                      </View>
                    )}
                  </View>
                );
              })
            )}

            {canEdit && (
              <TouchableOpacity
                style={styles.btnAddCustom}
                onPress={() => setShowAddCustomModal(true)}
                activeOpacity={0.8}
              >
                <Text style={styles.btnAddCustomText}>＋ Thêm bệnh / mũi đã tiêm ngoài phác đồ</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </ScrollView>

      {/* MODAL THÊM MŨI TÙY CHỈNH */}
      <Modal visible={showAddCustomModal} transparent animationType="slide" onRequestClose={() => setShowAddCustomModal(false)}>
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowAddCustomModal(false)}
        >
          <TouchableWithoutFeedback>
            <View style={styles.modalContainer}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>➕ Thêm Mũi Đã Tiêm Ngoài Phác Đồ</Text>
                <TouchableOpacity onPress={() => setShowAddCustomModal(false)} style={styles.modalCloseBtn}>
                  <Text style={styles.modalClose}>✕</Text>
                </TouchableOpacity>
              </View>

            <ScrollView style={styles.modalScroll} keyboardShouldPersistTaps="handled">
              <View style={styles.familySyncNote}>
                <Text style={styles.familySyncNoteText}>
                  💡 <Text style={{ fontWeight: '700' }}>Tự động đồng bộ:</Text> Mũi tiêm này sẽ được thêm vào sổ theo dõi của tất cả thành viên trong gia đình. Từng thành viên sẽ chủ động xác nhận Đã tiêm hoặc Bỏ qua theo nhu cầu thực tế.
                </Text>
              </View>

              <Text style={styles.fieldLabel}>🛡️ Loại bệnh / Vắc xin (*)</Text>
              <TextInput
                style={styles.input}
                value={customVaccineName}
                onChangeText={setCustomVaccineName}
                placeholder="Ví dụ: Cúm, Viêm gan A, Bệnh do phế cầu..."
                placeholderTextColor="#94A3B8"
              />

              <Text style={styles.fieldLabel}>📅 Ngày đã tiêm (*)</Text>
              <TouchableOpacity style={styles.customDateField} onPress={() => setShowCustomDatePicker(true)}>
                <Text style={customAdministeredDate ? styles.customDateValue : styles.customDatePlaceholder}>
                  {customAdministeredDate ? formatVNDate(customAdministeredDate) : 'Chọn ngày đã tiêm'}
                </Text>
                <Text style={styles.customDateIcon}>▦</Text>
              </TouchableOpacity>

              <Text style={styles.fieldLabel}>🏥 Cơ sở tiêm chủng</Text>
              <TextInput
                style={styles.input}
                value={customLocation}
                onChangeText={setCustomLocation}
                placeholder="Ví dụ: Trung tâm Tiêm chủng VNVC, Trạm Y tế..."
                placeholderTextColor="#94A3B8"
              />

              <Text style={styles.fieldLabel}>🏷️ Số lô vắc xin</Text>
              <TextInput
                style={styles.input}
                value={customBatch}
                onChangeText={setCustomBatch}
                placeholder="Lot No. trên nhãn hoặc sổ tiêm"
                placeholderTextColor="#94A3B8"
              />

              <Text style={styles.fieldLabel}>📝 Ghi chú</Text>
              <TextInput
                style={[styles.input, { height: 60 }]}
                value={customNotes}
                onChangeText={setCustomNotes}
                placeholder="Ghi chú thêm về phản ứng sau tiêm..."
                placeholderTextColor="#94A3B8"
                multiline
              />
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
                  <Text style={styles.btnConfirmText}>Lưu Mũi Tiêm</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      {/* DATE PICKER CHO MŨI TÙY CHỈNH */}
      <Modal visible={showCustomDatePicker} transparent animationType="slide" onRequestClose={() => setShowCustomDatePicker(false)}>
        <TouchableOpacity
          style={styles.customCalendarOverlay}
          activeOpacity={1}
          onPress={() => setShowCustomDatePicker(false)}
        >
          <TouchableWithoutFeedback>
            <View style={styles.customCalendarCard}>
              <View style={styles.customCalendarHeader}>
                <Text style={styles.modalTitle}>Chọn ngày tiêm</Text>
                <TouchableOpacity onPress={() => setShowCustomDatePicker(false)}>
                  <Text style={styles.modalClose}>✕</Text>
                </TouchableOpacity>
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
          </TouchableWithoutFeedback>
        </TouchableOpacity>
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

  // Authority source banner
  sourceBanner: {
    backgroundColor: '#F0FDFA',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#CCFBF1',
  },
  sourceBannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
    gap: 6,
  },
  sourceBannerIcon: { fontSize: 16 },
  sourceBannerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F766E',
  },
  sourceBannerDesc: {
    fontSize: 11,
    color: '#115E59',
    lineHeight: 17,
  },

  // Age filter tabs
  ageFilterWrapper: {
    marginBottom: 12,
  },
  ageFilterScroll: {
    gap: 8,
    paddingVertical: 2,
  },
  ageTabChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  ageTabChipActive: {
    backgroundColor: '#0D9488',
    borderColor: '#0D9488',
  },
  ageTabChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  ageTabChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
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

  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  overviewTitle: {
    fontSize: 15, fontWeight: '700', color: '#0F172A',
  },
  overviewCountBadge: {
    fontSize: 12,
    color: '#0D9488',
    fontWeight: '600',
    backgroundColor: '#E6F4F1',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  noFilterCard: {
    backgroundColor: '#FFFFFF',
    padding: 20,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginVertical: 10,
  },
  noFilterText: {
    fontSize: 13,
    color: '#64748B',
    fontStyle: 'italic',
  },

  // Disease Card Container
  diseaseCardContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  diseaseCardHeader: {
    padding: 14,
  },
  diseaseCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  diseaseNameWrap: {
    flex: 1,
    marginRight: 10,
  },
  diseaseCardName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  diseaseAge: {
    marginTop: 4,
    fontSize: 11,
    color: '#64748B',
  },
  diseaseCardMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  progressPill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  progressPillComplete: {
    backgroundColor: '#DCFCE7',
  },
  diseaseProgress: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F766E',
  },
  diseaseProgressComplete: {
    color: '#15803D',
  },
  expandChevron: {
    fontSize: 12,
    color: '#94A3B8',
    fontWeight: '700',
  },

  // Accordion Body
  accordionBody: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    padding: 14,
    backgroundColor: '#FAFAFA',
  },
  protocolBox: {
    backgroundColor: '#EFF6FF',
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  protocolHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  protocolBadge: {
    backgroundColor: '#2563EB',
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '700',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  protocolTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E40AF',
  },
  protocolInterval: {
    fontSize: 11,
    color: '#1E3A8A',
    lineHeight: 16,
  },

  doseSectionHeading: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 8,
  },
  doseItemCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  doseItemCardDone: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  doseItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  doseItemInfo: {
    flex: 1,
    marginRight: 8,
  },
  doseItemName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  doseItemDate: {
    fontSize: 11,
    color: '#475569',
    marginTop: 2,
  },
  doseItemReminder: {
    fontSize: 10,
    color: '#0284C7',
    marginTop: 2,
    fontWeight: '500',
  },
  doseItemActions: {
    alignItems: 'flex-end',
  },
  doneWrap: {
    alignItems: 'flex-end',
    gap: 4,
  },
  doneBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  doneBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
  },
  btnUndo: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  btnUndoText: {
    fontSize: 10,
    color: '#94A3B8',
    textDecorationLine: 'underline',
  },
  actionBtnRow: {
    flexDirection: 'row',
    gap: 6,
  },
  btnCheckDone: {
    backgroundColor: '#0D9488',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  btnCheckDoneText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  btnSkip: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  btnSkipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },

  // Disease Info Toggle & Dropdown
  btnToggleDiseaseInfo: {
    marginTop: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    alignItems: 'center',
  },
  btnToggleDiseaseInfoText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  diseaseDetailsDropdown: {
    marginTop: 8,
    padding: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dropdownHeading: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0F766E',
    marginTop: 6,
    marginBottom: 2,
  },
  dropdownBody: {
    fontSize: 11,
    color: '#475569',
    lineHeight: 16,
  },

  btnAddCustom: {
    backgroundColor: '#F0FDF4',
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderStyle: 'dashed',
    marginTop: 10,
  },
  btnAddCustomText: { fontSize: 13, fontWeight: '700', color: '#15803D' },

  // Custom date modal
  customDateField: {
    minHeight: 42,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
  },
  customDateValue: { fontSize: 13, color: '#0F172A', fontWeight: '600' },
  customDatePlaceholder: { fontSize: 13, color: '#94A3B8' },
  customDateIcon: { fontSize: 18, color: '#0D9488' },
  customCalendarOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  customCalendarCard: { padding: 16, backgroundColor: '#FFFFFF', borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  customCalendarHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },

  // Modal styles
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24,
    maxHeight: '92%', paddingBottom: 8,
  },
  modalHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 16, borderBottomWidth: 1, borderBottomColor: '#F1F5F9',
  },
  modalTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  modalCloseBtn: { padding: 4 },
  modalClose: { fontSize: 18, color: '#64748B' },
  modalScroll: { maxHeight: 380, paddingHorizontal: 16, paddingTop: 4 },
  fieldLabel: {
    fontSize: 12, fontWeight: '600', color: '#334155', marginBottom: 4, marginTop: 12,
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
  familySyncNote: {
    backgroundColor: '#EFF6FF',
    borderRadius: 8,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  familySyncNoteText: {
    fontSize: 11,
    color: '#1E40AF',
    lineHeight: 16,
  },
});
