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
import { authService } from '../../api/auth.service';
import { useAuth } from '../../context/AuthContext';
import { useFamily } from '../../context/FamilyContext';
import { VaccineScheduleItem } from '../../types';
import { BirthDateInputModal } from './BirthDateInputModal';
import { AddDoseForDiseaseModal } from './AddDoseForDiseaseModal';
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
  const source = (group || '').trim();
  if (/sơ sinh/i.test(source)) return 'Lúc sơ sinh (trong 24h đầu)';
  const match = source.match(/(?:từ|trên|dưới)\s+\d+\s*(?:(?:đến|[–-])\s*(?:dưới\s+)?\d+\s*)?(?:tuần|tháng|tuổi)|\d+\s*(?:(?:đến|[–-])\s*(?:dưới\s+)?\d+\s*)?(?:tuần|tháng|tuổi)/i);
  if (match) {
    let lbl = match[0].replace(/\s+/g, ' ').trim();
    return lbl;
  }
  if (months === 0) return 'Lúc sơ sinh (trong 24h đầu)';
  if (months === undefined || months === null || months < 0) return 'Theo lịch chỉ định';
  if (months < 12) return `${months} tháng tuổi`;
  if (months === 12) return '12 tháng (1 tuổi)';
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
  if (norm.includes('zona')) {
    return {
      doseCountText: 'Phác đồ 2 mũi (Shingrix)',
      intervalText: 'Mũi 1 từ 50 tuổi. Mũi 2 cách mũi 1 từ 2 đến 6 tháng. Bảo vệ hiệu quả trên 90%.',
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
  const { user, refreshProfile } = useAuth();
  const { families, selfMember, activeMember, refreshFamilies } = useFamily();

  // Kiểm tra thành viên hiện tại có phải là chính tài khoản đang đăng nhập hay không
  const isSelfUser = useMemo(() => {
    if (!user) return false;
    if (selfMember && (selfMember.member_id === memberId || selfMember.user_id === user.id)) {
      return true;
    }
    if (activeMember && activeMember.memberId === memberId && (activeMember.userId === user.id || !activeMember.userId)) {
      return true;
    }
    const matched = (families || []).find((f) => f.member_id === memberId);
    if (matched && (matched.user_id === user.id || !matched.is_dependent)) {
      return true;
    }
    const uName = (user.fullName || user.full_name || '').trim().toLowerCase();
    const mName = (memberName || '').trim().toLowerCase();
    return Boolean(uName && mName && uName === mName);
  }, [user, selfMember, activeMember, families, memberId, memberName]);

  // Main view mode: 'lifetime' (toàn bộ trong đời) vs 'upcoming_year' (mũi sắp tới trong năm theo tuổi)
  const [activeMainTab, setActiveMainTab] = useState<'lifetime' | 'upcoming_year'>('lifetime');

  const [schedules, setSchedules] = useState<VaccineScheduleItem[]>([]);
  const [catalogTemplates, setCatalogTemplates] = useState<any[]>([]);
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
  const [addDoseForDisease, setAddDoseForDisease] = useState<string | null>(null);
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

  // Tính tuổi hiện tại chi tiết của thành viên
  const memberAgeInfo = useMemo(() => {
    if (!suggestedBirthDate) return null;
    const dob = new Date(suggestedBirthDate);
    if (isNaN(dob.getTime())) return null;
    const now = new Date();

    let months = (now.getFullYear() - dob.getFullYear()) * 12 + (now.getMonth() - dob.getMonth());
    if (now.getDate() < dob.getDate()) {
      months = Math.max(0, months - 1);
    }
    const years = Math.floor(months / 12);
    const remMonths = months % 12;

    const diffMs = now.getTime() - dob.getTime();
    const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    let ageDisplay = '';
    if (years === 0) {
      if (months === 0) {
        ageDisplay = `${days} ngày tuổi`;
      } else {
        ageDisplay = `${months} tháng tuổi`;
      }
    } else if (years < 6) {
      ageDisplay = remMonths > 0 ? `${years} tuổi ${remMonths} tháng` : `${years} tuổi`;
    } else {
      ageDisplay = `${years} tuổi`;
    }

    return {
      dob,
      dobFormatted: formatVNDate(suggestedBirthDate),
      months,
      years,
      days,
      ageDisplay,
    };
  }, [suggestedBirthDate]);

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
      const completedCandidate = candidates.find((c) => c.status === 'completed');
      if (completedCandidate) {
        deduped.push(completedCandidate);
        continue;
      }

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

  // Toàn bộ danh mục mũi tiêm trọn đời đồng nhất từ database catalog cho mọi thành viên
  const lifetimeVaccines = useMemo(() => {
    const safeSchedules = Array.isArray(schedules) ? schedules : [];
    const safeTemplates = Array.isArray(catalogTemplates) ? catalogTemplates : [];

    if (safeTemplates.length === 0) {
      return safeSchedules;
    }

    // Helper tính ngày dự kiến từ ngày sinh
    const calcScheduledDate = (months: number, days = 0) => {
      if (!suggestedBirthDate) return '';
      const parts = suggestedBirthDate.slice(0, 10).split('-').map(Number);
      if (parts.length < 3 || parts.some(isNaN)) return '';
      const [y, m, d] = parts;
      const targetMonth = new Date(Date.UTC(y, m - 1 + months, 1));
      const lastDay = new Date(Date.UTC(targetMonth.getUTCFullYear(), targetMonth.getUTCMonth() + 1, 0)).getUTCDate();
      const dayOfMonth = Math.min(d, lastDay);
      const res = new Date(Date.UTC(targetMonth.getUTCFullYear(), targetMonth.getUTCMonth(), dayOfMonth + days));
      return res.toISOString().slice(0, 10);
    };

    // Ánh xạ từng template trong catalog với trạng thái thực tế của thành viên
    const mappedCatalogItems: VaccineScheduleItem[] = safeTemplates.map((t) => {
      // Tìm xem thành viên đã có ghi nhận mũi này chưa
      const matched = safeSchedules.find((s) => {
        if (s.catalog_template_id && s.catalog_template_id === t.id) return true;
        const sDis = (s.disease_prevented || s.vaccine_name || '').toLowerCase().trim();
        const tDis = (t.disease_name || t.disease || '').toLowerCase().trim();
        return sDis === tDis && Number(s.dose_order) === Number(t.dose_order);
      });

      if (matched) {
        return {
          ...matched,
          disease_prevented: matched.disease_prevented || t.disease_name || t.disease,
          vaccine_name: matched.vaccine_name || t.disease_name || t.disease,
          dose_name: matched.dose_name || t.dose_name || t.doseName,
          target_age_months: matched.target_age_months ?? t.target_age_months ?? t.ageMonths,
          target_age_group: matched.target_age_group || t.target_age_group || t.ageGroup,
          catalog_template_id: t.id,
        };
      }

      // Chưa có trong schedules của thành viên -> tạo item mẫu đồng bộ từ database
      return {
        id: `catalog-${t.id}`,
        family_member_id: memberId,
        vaccine_name: t.disease_name || t.disease,
        disease_prevented: t.disease_name || t.disease,
        dose_order: t.dose_order || t.doseOrder || 1,
        dose_name: t.dose_name || t.doseName || `Mũi ${t.dose_order || 1}`,
        target_age_months: t.target_age_months ?? t.ageMonths ?? 0,
        target_age_group: t.target_age_group || t.ageGroup || '',
        scheduled_date: calcScheduledDate(t.target_age_months ?? t.ageMonths ?? 0, t.target_age_days ?? t.ageDays ?? 0),
        status: 'scheduled' as const,
        advance_alert_days: t.advance_alert_days ?? t.advanceAlertDays ?? 7,
        catalog_template_id: t.id,
      };
    });

    // Thêm các mũi tiêm riêng tùy chỉnh (custom) của thành viên nếu có
    const customItems = safeSchedules.filter(
      (s) => (s as any).is_custom || !safeTemplates.some((t) => t.id === s.catalog_template_id)
    );

    return [...mappedCatalogItems, ...customItems];
  }, [catalogTemplates, schedules, suggestedBirthDate, memberId]);

  // Phân tích các mũi tiêm trong năm dựa vào tuổi hiện tại từ danh mục trọn đời
  const upcomingYearAnalysis = useMemo(() => {
    if (!memberAgeInfo) {
      return {
        overdue: [],
        dueThisMonth: [],
        upcomingYear: [],
        annualBoosterNeeded: false,
        completedThisYear: [],
        totalActionRequired: 0,
      };
    }

    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const thirtyDaysLater = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const thirtyDaysStr = thirtyDaysLater.toISOString().slice(0, 10);
    const oneYearLater = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
    const oneYearStr = oneYearLater.toISOString().slice(0, 10);

    const overdue: VaccineScheduleItem[] = [];
    const dueThisMonth: VaccineScheduleItem[] = [];
    const upcomingYear: VaccineScheduleItem[] = [];
    const completedThisYear: VaccineScheduleItem[] = [];

    lifetimeVaccines.forEach((item) => {
      const isCompleted = item.status === 'completed';
      const scheduled = item.scheduled_date ? item.scheduled_date.slice(0, 10) : '';
      const administered = item.administered_date ? item.administered_date.slice(0, 10) : '';
      const targetMonths = item.target_age_months ?? -1;

      if (isCompleted) {
        if (administered) {
          const admDate = new Date(administered);
          const diffDays = (now.getTime() - admDate.getTime()) / (1000 * 60 * 60 * 24);
          if (diffDays >= 0 && diffDays <= 365) {
            completedThisYear.push(item);
          }
        }
        return;
      }

      // Chưa tiêm
      const isPastDate = scheduled && scheduled < todayStr;
      const isPastAge = targetMonths >= 0 && targetMonths < memberAgeInfo.months;

      if (isPastDate || isPastAge || item.status === 'overdue') {
        overdue.push(item);
      } else if (scheduled && scheduled <= thirtyDaysStr) {
        dueThisMonth.push(item);
      } else if (
        (scheduled && scheduled <= oneYearStr) ||
        (targetMonths >= memberAgeInfo.months && targetMonths <= memberAgeInfo.months + 12)
      ) {
        upcomingYear.push(item);
      }
    });

    // Kiểm tra Cúm mùa định kỳ hàng năm
    const hasFluPastYear = lifetimeVaccines.some((s) => {
      const isFlu = /cúm/i.test(s.vaccine_name || '') || /cúm/i.test(s.disease_prevented || '');
      if (!isFlu || s.status !== 'completed' || !s.administered_date) return false;
      const adm = new Date(s.administered_date);
      const diffDays = (now.getTime() - adm.getTime()) / (1000 * 60 * 60 * 24);
      return diffDays >= 0 && diffDays <= 365;
    });

    const annualBoosterNeeded = memberAgeInfo.months >= 6 && !hasFluPastYear;
    const totalActionRequired = overdue.length + dueThisMonth.length + upcomingYear.length + (annualBoosterNeeded ? 1 : 0);

    return {
      overdue,
      dueThisMonth,
      upcomingYear,
      annualBoosterNeeded,
      completedThisYear,
      totalActionRequired,
    };
  }, [lifetimeVaccines, memberAgeInfo]);

  const diseaseCards = useMemo(() => {
    const groups = new Map<string, { name: string; items: VaccineScheduleItem[] }>();
    lifetimeVaccines.forEach((item) => {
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
  }, [lifetimeVaccines, deduplicateDiseaseDoses]);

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
          return (months > 216 && months < 600) || group.includes('người lớn') || group.includes('trưởng thành') || group.includes('thai');
        }
        if (selectedAgeTab === 'senior') {
          return months >= 600 || group.includes('người cao tuổi') || group.includes('50') || group.includes('60') || group.includes('già');
        }
        return true;
      });
    });
  }, [diseaseCards, selectedAgeTab]);

  const fetchVaccines = useCallback(async () => {
    if (!memberId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [catalogRes, memberRes] = await Promise.all([
        vaccineService.getCatalog().catch(() => []),
        vaccineService.getMemberSchedule(memberId),
      ]);
      setCatalogTemplates(catalogRes || []);
      setSchedules(memberRes.vaccines || []);

      // Tự động đồng bộ ngày sinh từ trang cá nhân nếu tiêm chủng chưa có
      let effectiveBirthDate = memberRes.birthDate;
      if (!effectiveBirthDate && isSelfUser) {
        const userDob = (user?.dateOfBirth || user?.date_of_birth || '').slice(0, 10);
        if (userDob && /^\d{4}-\d{2}-\d{2}$/.test(userDob)) {
          effectiveBirthDate = userDob;
          familyService.updateMemberBirthDate(memberId, memberName, userDob).catch(() => {});
        }
      }

      setNeedsBirthDate(!effectiveBirthDate);
      setSuggestedBirthDate(effectiveBirthDate);
      await syncVaccineReminders(memberRes.vaccines || [], memberName, memberId);
    } catch (e) {
      console.warn('Lỗi lấy lịch tiêm chủng:', e);
    } finally {
      setLoading(false);
    }
  }, [memberId, memberName, isSelfUser, user]);

  useFocusEffect(useCallback(() => {
    fetchVaccines();
  }, [fetchVaccines]));

  const handleBirthDateConfirm = async (birthDate: string) => {
    setGenerating(true);
    try {
      await familyService.updateMemberBirthDate(memberId, memberName, birthDate);
      // Tự động đồng bộ sang trang cá nhân nếu là tài khoản người dùng
      if (isSelfUser && user) {
        try {
          await authService.updateProfile({
            fullName: user.fullName || user.full_name || memberName,
            dateOfBirth: birthDate,
          });
          refreshProfile().catch(() => {});
        } catch (err) {
          console.warn('Lỗi đồng bộ ngày sinh sang trang cá nhân:', err);
        }
      }
      refreshFamilies().catch(() => {});
      await requestLocalNotificationPermission();
      await vaccineService.generateSchedule(memberId, birthDate);
      setNeedsBirthDate(false);
      await fetchVaccines();
      showAppAlert('Thành công', `Đã đồng bộ và cập nhật ngày sinh cho ${memberName}!`);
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
      if (item.id && !item.id.startsWith('catalog-')) {
        await vaccineService.recordShot(item.id, {
          administeredDate: today,
          status: 'completed',
          notes: item.notes || 'Đã tiêm chủng đầy đủ',
        });
      } else {
        await vaccineService.addCustomVaccine({
          familyMemberId: memberId,
          vaccineName: item.vaccine_name,
          diseasePrevented: item.disease_prevented,
          doseName: item.dose_name,
          scheduledDate: item.scheduled_date || today,
          administeredDate: today,
          status: 'completed',
          notes: 'Đã tiêm chủng đầy đủ',
        });
      }
      showAppAlert('Thành công', `Đã ghi nhận hoàn thành ${item.dose_name || item.vaccine_name}!`);
      await fetchVaccines();
    } catch (e: any) {
      showAppAlert('Lỗi', e?.response?.data?.message || 'Không thể cập nhật trạng thái mũi tiêm.');
    }
  };

  const handleUndoComplete = async (item: VaccineScheduleItem) => {
    try {
      if (item.id && !item.id.startsWith('catalog-')) {
        await vaccineService.recordShot(item.id, {
          administeredDate: item.scheduled_date,
          status: 'upcoming',
          notes: 'Chưa tiêm',
        });
      }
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
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập tên vắc xin và ngày tiêm hoặc ngày khuyến nghị.');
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

  const handleQuickAddFluShot = () => {
    const today = new Date().toISOString().slice(0, 10);
    setCustomVaccineName('Vắc xin cúm mùa hàng năm');
    setCustomScheduledDate(today);
    setCustomAdministeredDate(today);
    setCustomNotes('Tiêm nhắc cúm mùa định kỳ hàng năm bảo vệ hô hấp');
    setShowAddCustomModal(true);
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

  const totalCount = lifetimeVaccines.length;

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

      {/* Modal thêm mũi tiêm theo hãng & liều lượng cho từng bệnh */}
      <AddDoseForDiseaseModal
        visible={Boolean(addDoseForDisease)}
        diseaseName={addDoseForDisease || ''}
        memberId={memberId}
        memberName={memberName}
        onClose={() => setAddDoseForDisease(null)}
        onSuccess={async () => {
          await fetchVaccines();
        }}
      />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* THANH CHUYỂN TAB CHÍNH: DANH MỤC TRỌN ĐỜI vs MŨI SẮP TỚI TRONG NĂM */}
        <View style={styles.mainTabNavWrapper}>
          <TouchableOpacity
            style={[styles.mainTabBtn, activeMainTab === 'lifetime' && styles.mainTabBtnActive]}
            onPress={() => setActiveMainTab('lifetime')}
            activeOpacity={0.8}
          >
            <Text style={[styles.mainTabBtnIcon, activeMainTab === 'lifetime' && styles.mainTabBtnIconActive]}>💉</Text>
            <View>
              <Text style={[styles.mainTabBtnTitle, activeMainTab === 'lifetime' && styles.mainTabBtnTitleActive]}>
                Mũi Tiêm Trọn Đời
              </Text>
              <Text style={[styles.mainTabBtnSub, activeMainTab === 'lifetime' && styles.mainTabBtnSubActive]}>
                Danh mục tiêm cả đời
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.mainTabBtn, activeMainTab === 'upcoming_year' && styles.mainTabBtnActive]}
            onPress={() => setActiveMainTab('upcoming_year')}
            activeOpacity={0.8}
          >
            <Text style={[styles.mainTabBtnIcon, activeMainTab === 'upcoming_year' && styles.mainTabBtnIconActive]}>📅</Text>
            <View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Text style={[styles.mainTabBtnTitle, activeMainTab === 'upcoming_year' && styles.mainTabBtnTitleActive]}>
                  Sắp Tới Trong Năm
                </Text>
                {upcomingYearAnalysis.totalActionRequired > 0 && (
                  <View style={styles.badgeActionCount}>
                    <Text style={styles.badgeActionCountText}>{upcomingYearAnalysis.totalActionRequired}</Text>
                  </View>
                )}
              </View>
              <Text style={[styles.mainTabBtnSub, activeMainTab === 'upcoming_year' && styles.mainTabBtnSubActive]}>
                Theo tuổi hiện tại
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* BANNER NHẮC NHẬP NGÀY SINH NẾU CHƯA CÓ */}
        {(needsBirthDate || !suggestedBirthDate) && (
          <View style={styles.birthDateNoticeCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.birthDateNoticeTitle}>💡 Chưa có ngày sinh của {memberName}</Text>
              <Text style={styles.birthDateNoticeDesc}>
                Nhập ngày sinh để hệ thống tính toán ngày hẹn dự kiến và phân tích chính xác các mũi tiêm trong năm nay theo tuổi.
              </Text>
            </View>
            {canEdit && (
              <TouchableOpacity
                style={styles.btnSetBirthDate}
                onPress={() => setNeedsBirthDate(true)}
                activeOpacity={0.8}
              >
                <Text style={styles.btnSetBirthDateText}>Nhập ngày sinh</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* KHI CHƯA CÓ LỊCH TIÊM */}
        {!needsBirthDate && totalCount === 0 && (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyIcon}>💉</Text>
            <Text style={styles.emptyTitle}>Chưa có lịch tiêm chủng</Text>
            <Text style={styles.emptyDesc}>
              Xác nhận ngày sinh của {memberName} để tạo lịch dự kiến theo chuẩn Tiêm chủng mở rộng Việt Nam và WHO.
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

        {/* ========================================================================= */}
        {/* TAB 1: DANH MỤC CÁC MŨI TIÊM TRỌN ĐỜI CẢ ĐỜI PHẢI TIÊM */}
        {/* ========================================================================= */}
        {totalCount > 0 && activeMainTab === 'lifetime' && (
          <>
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

            <View style={styles.sectionHeaderRow}>
              <View>
                <Text style={styles.overviewTitle}>Danh mục mũi tiêm trọn đời: {memberName}</Text>
                <Text style={styles.overviewSub}>Toàn bộ các mũi tiêm phòng từ sơ sinh đến người cao tuổi</Text>
              </View>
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
                          <Text style={styles.diseaseAge}>Độ tuổi áp dụng: {card.ages.join(', ')}</Text>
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
                          const ageLabel = getAgeOnlyLabel(item.target_age_group, item.target_age_months);
                          return (
                            <View key={item.id || idx} style={[styles.doseItemCard, isDone && styles.doseItemCardDone]}>
                              <View style={styles.doseItemHeader}>
                                <View style={styles.doseItemInfo}>
                                  <View style={styles.doseItemTitleRow}>
                                    <Text style={styles.doseItemName}>
                                      {(item as any).isBirthDose || (item.dose_name && /sơ sinh/i.test(item.dose_name))
                                        ? `Liều sơ sinh: ${item.dose_name || item.vaccine_name}`
                                        : `Mũi ${item.dose_order}: ${item.dose_name || item.vaccine_name}`}
                                    </Text>
                                  </View>

                                  {/* Độ tuổi tiêm khuyến nghị chuẩn */}
                                  <View style={styles.doseAgeBadgeRow}>
                                    <View style={[styles.doseAgeBadge, isDone && styles.doseAgeBadgeDone]}>
                                      <Text style={[styles.doseAgeBadgeText, isDone && styles.doseAgeBadgeTextDone]}>
                                        👶 Độ tuổi tiêm: <Text style={{ fontWeight: '800' }}>{ageLabel}</Text>
                                      </Text>
                                    </View>
                                  </View>

                                  {/* Hãng vắc-xin / Tên thương mại nếu có */}
                                  {Boolean(item.vaccine_name && item.vaccine_name !== card.name) && (
                                    <Text style={styles.doseItemVaccineName}>
                                      💉 Hãng / Vắc-xin: <Text style={{ fontWeight: '700', color: '#0F766E' }}>{item.vaccine_name}</Text>
                                    </Text>
                                  )}

                                  {/* Ngày tiêm / Ngày khuyến nghị */}
                                  <Text style={styles.doseItemDate}>
                                    📅 {isDone ? 'Đã tiêm ngày: ' : 'Ngày khuyến nghị: '}
                                    <Text style={{ fontWeight: '700', color: isDone ? '#15803D' : '#0F172A' }}>
                                      {formatVNDate(isDone ? item.administered_date : item.scheduled_date)}
                                    </Text>
                                  </Text>

                                  {/* Cơ sở tiêm & Số lô nếu có */}
                                  {isDone && (item.administered_location || item.batch_number) ? (
                                    <View style={styles.doseMetaWrap}>
                                      {item.administered_location ? (
                                        <Text style={styles.doseMetaTag}>🏥 {item.administered_location}</Text>
                                      ) : null}
                                      {item.batch_number ? (
                                        <Text style={styles.doseMetaTag}>🏷️ Lô: {item.batch_number}</Text>
                                      ) : null}
                                    </View>
                                  ) : null}

                                  {/* Ghi chú & Liều lượng nếu có */}
                                  {item.notes ? (
                                    <Text style={styles.doseItemNotes} numberOfLines={2}>
                                      📝 {item.notes}
                                    </Text>
                                  ) : null}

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
                                        <Text style={styles.doneBadgeText}>✓ Đã tiêm</Text>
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

                        {/* Nút thêm mũi tiêm mới theo hãng / liều lượng cho bệnh này */}
                        {canEdit && (
                          <TouchableOpacity
                            style={styles.btnAddDoseForDisease}
                            onPress={() => setAddDoseForDisease(card.name)}
                            activeOpacity={0.8}
                          >
                            <View style={styles.btnAddDoseForDiseaseLeft}>
                              <Text style={styles.btnAddDoseForDiseasePlus}>＋</Text>
                            </View>
                            <View style={styles.btnAddDoseForDiseaseContent}>
                              <Text style={styles.btnAddDoseForDiseaseTitle}>
                                Thêm mũi tiêm mới cho {card.name}
                              </Text>
                              <Text style={styles.btnAddDoseForDiseaseSub}>
                                Chọn theo hãng vắc-xin, liều lượng riêng hoặc mũi nhắc bổ sung
                              </Text>
                            </View>
                          </TouchableOpacity>
                        )}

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

        {/* ========================================================================= */}
        {/* TAB 2: MŨI TIÊM SẮP TỚI TRONG NĂM (DỰA VÀO TUỔI HIỆN TẠI) */}
        {/* ========================================================================= */}
        {totalCount > 0 && activeMainTab === 'upcoming_year' && (
          <View style={styles.upcomingYearSection}>
            {/* THẺ THÔNG TIN ĐỘ TUỔI THÀNH VIÊN */}
            {memberAgeInfo && (
              <View style={styles.ageProfileCard}>
                <View style={styles.ageProfileTop}>
                  <View style={styles.ageAvatarCircle}>
                    <Text style={styles.ageAvatarIcon}>
                      {memberAgeInfo.years < 1 ? '👶' : memberAgeInfo.years < 7 ? '🧒' : memberAgeInfo.years < 19 ? '🎒' : memberAgeInfo.years < 50 ? '🧑' : '🧓'}
                    </Text>
                  </View>
                  <View style={styles.ageProfileInfo}>
                    <Text style={styles.ageProfileName}>{memberName}</Text>
                    <TouchableOpacity
                      onPress={() => setNeedsBirthDate(true)}
                      activeOpacity={0.7}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}
                    >
                      <Text style={styles.ageProfileDetail}>
                        🎂 Sinh ngày: <Text style={{ fontWeight: '700', textDecorationLine: 'underline', color: '#0D9488' }}>{memberAgeInfo.dobFormatted}</Text>
                      </Text>
                      <Text style={{ fontSize: 11, color: '#0D9488' }}>✎</Text>
                    </TouchableOpacity>
                    <View style={styles.ageBadgeRow}>
                      <View style={styles.ageCurrentBadge}>
                        <Text style={styles.ageCurrentBadgeText}>⏳ Tuổi hiện tại: {memberAgeInfo.ageDisplay}</Text>
                      </View>
                    </View>
                  </View>
                </View>

                {/* Tóm tắt tình trạng tiêm trong năm */}
                <View style={styles.ageStatsRow}>
                  <View style={styles.ageStatItem}>
                    <Text style={[styles.ageStatNum, { color: upcomingYearAnalysis.overdue.length > 0 ? '#DC2626' : '#15803D' }]}>
                      {upcomingYearAnalysis.overdue.length}
                    </Text>
                    <Text style={styles.ageStatLabel}>Quá hạn / Tiêm bù</Text>
                  </View>
                  <View style={styles.ageStatDivider} />
                  <View style={styles.ageStatItem}>
                    <Text style={[styles.ageStatNum, { color: '#0284C7' }]}>
                      {upcomingYearAnalysis.dueThisMonth.length + upcomingYearAnalysis.upcomingYear.length}
                    </Text>
                    <Text style={styles.ageStatLabel}>Đến hạn trong năm</Text>
                  </View>
                  <View style={styles.ageStatDivider} />
                  <View style={styles.ageStatItem}>
                    <Text style={[styles.ageStatNum, { color: '#16A34A' }]}>
                      {upcomingYearAnalysis.completedThisYear.length}
                    </Text>
                    <Text style={styles.ageStatLabel}>Đã tiêm năm nay</Text>
                  </View>
                </View>
              </View>
            )}

            {/* DANH SÁCH 1: CÁC MŨI QUÁ HẠN / CẦN TIÊM BÙ NGAY */}
            {upcomingYearAnalysis.overdue.length > 0 && (
              <View style={styles.upcomingGroup}>
                <View style={[styles.groupHeadingRow, styles.groupHeadingOverdue]}>
                  <Text style={styles.groupHeadingIcon}>⚠️</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.groupHeadingTitleOverdue}>Mũi quá hạn / Cần tiêm bù ngay ({upcomingYearAnalysis.overdue.length})</Text>
                    <Text style={styles.groupHeadingSubOverdue}>
                      Đã qua mốc tuổi khuyến cáo nhưng chưa ghi nhận tiêm. Cần tiêm bù sớm để đảm bảo kháng thể!
                    </Text>
                  </View>
                </View>

                {upcomingYearAnalysis.overdue.map((item) => (
                  <View key={item.id} style={[styles.upcomingCard, styles.upcomingCardOverdue]}>
                    <View style={styles.upcomingCardHeader}>
                      <View style={{ flex: 1 }}>
                        <View style={styles.upcomingStatusTagRow}>
                          <View style={styles.tagOverdue}>
                            <Text style={styles.tagOverdueText}>CẦN TIÊM BÙ</Text>
                          </View>
                          <Text style={styles.tagAgeGroup}>{getAgeOnlyLabel(item.target_age_group, item.target_age_months)}</Text>
                        </View>
                        <Text style={styles.upcomingVaccineName}>{item.disease_prevented || item.vaccine_name}</Text>
                        <Text style={styles.upcomingDoseName}>
                          Liều tiêm: <Text style={{ fontWeight: '700' }}>{item.dose_name || `Mũi ${item.dose_order}`}</Text>
                        </Text>
                        <Text style={styles.upcomingDateText}>
                          Lịch khuyến nghị: <Text style={{ color: '#DC2626', fontWeight: '700' }}>{formatVNDate(item.scheduled_date)}</Text>
                        </Text>
                        {canEdit && (
                          <TouchableOpacity
                            style={styles.btnBrandDoseUpcoming}
                            onPress={() => setAddDoseForDisease(item.disease_prevented || item.vaccine_name)}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.btnBrandDoseUpcomingText}>➕ Thêm liều theo hãng vắc-xin</Text>
                          </TouchableOpacity>
                        )}
                      </View>

                      {canEdit && (
                        <View style={styles.upcomingActionCol}>
                          <TouchableOpacity
                            style={styles.btnDoneUpcoming}
                            onPress={() => handleToggleComplete(item)}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.btnDoneUpcomingText}>✓ Đã tiêm</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.btnSkipUpcoming}
                            onPress={() => handleSkipDose(item)}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.btnSkipUpcomingText}>Bỏ qua</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  </View>
                ))}
              </View>
            )}

            {/* DANH SÁCH 2: MŨI ĐẾN HẠN TRONG THÁNG (30 NGÀY TỚI) */}
            {upcomingYearAnalysis.dueThisMonth.length > 0 && (
              <View style={styles.upcomingGroup}>
                <View style={[styles.groupHeadingRow, styles.groupHeadingThisMonth]}>
                  <Text style={styles.groupHeadingIcon}>🔔</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.groupHeadingTitleThisMonth}>Đến hạn trong tháng này ({upcomingYearAnalysis.dueThisMonth.length})</Text>
                    <Text style={styles.groupHeadingSubThisMonth}>
                      Đến hạn trong 30 ngày tới. Hãy chuẩn bị liên hệ trung tâm tiêm chủng!
                    </Text>
                  </View>
                </View>

                {upcomingYearAnalysis.dueThisMonth.map((item) => (
                  <View key={item.id} style={[styles.upcomingCard, styles.upcomingCardThisMonth]}>
                    <View style={styles.upcomingCardHeader}>
                      <View style={{ flex: 1 }}>
                        <View style={styles.upcomingStatusTagRow}>
                          <View style={styles.tagThisMonth}>
                            <Text style={styles.tagThisMonthText}>TRONG THÁNG</Text>
                          </View>
                          <Text style={styles.tagAgeGroup}>{getAgeOnlyLabel(item.target_age_group, item.target_age_months)}</Text>
                        </View>
                        <Text style={styles.upcomingVaccineName}>{item.disease_prevented || item.vaccine_name}</Text>
                        <Text style={styles.upcomingDoseName}>
                          Liều tiêm: <Text style={{ fontWeight: '700' }}>{item.dose_name || `Mũi ${item.dose_order}`}</Text>
                        </Text>
                        <Text style={styles.upcomingDateText}>
                          Ngày khuyến nghị: <Text style={{ color: '#D97706', fontWeight: '700' }}>{formatVNDate(item.scheduled_date)}</Text>
                        </Text>
                        {canEdit && (
                          <TouchableOpacity
                            style={styles.btnBrandDoseUpcoming}
                            onPress={() => setAddDoseForDisease(item.disease_prevented || item.vaccine_name)}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.btnBrandDoseUpcomingText}>➕ Thêm liều theo hãng vắc-xin</Text>
                          </TouchableOpacity>
                        )}
                      </View>

                      {canEdit && (
                        <View style={styles.upcomingActionCol}>
                          <TouchableOpacity
                            style={styles.btnDoneUpcoming}
                            onPress={() => handleToggleComplete(item)}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.btnDoneUpcomingText}>✓ Đã tiêm</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  </View>
                ))}
              </View>
            )}

            {/* DANH SÁCH 3: CÁC MŨI SẮP TỚI TRONG NĂM TUỔI HIỆN TẠI */}
            {upcomingYearAnalysis.upcomingYear.length > 0 && (
              <View style={styles.upcomingGroup}>
                <View style={[styles.groupHeadingRow, styles.groupHeadingUpcoming]}>
                  <Text style={styles.groupHeadingIcon}>📅</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.groupHeadingTitleUpcoming}>
                      Lịch tiêm trong năm tuổi hiện tại ({upcomingYearAnalysis.upcomingYear.length})
                    </Text>
                    <Text style={styles.groupHeadingSubUpcoming}>
                      Các mũi theo phác đồ đến hạn trong vòng 12 tháng tới
                    </Text>
                  </View>
                </View>

                {upcomingYearAnalysis.upcomingYear.map((item) => (
                  <View key={item.id} style={styles.upcomingCard}>
                    <View style={styles.upcomingCardHeader}>
                      <View style={{ flex: 1 }}>
                        <View style={styles.upcomingStatusTagRow}>
                          <View style={styles.tagUpcoming}>
                            <Text style={styles.tagUpcomingText}>TRONG NĂM</Text>
                          </View>
                          <Text style={styles.tagAgeGroup}>{getAgeOnlyLabel(item.target_age_group, item.target_age_months)}</Text>
                        </View>
                        <Text style={styles.upcomingVaccineName}>{item.disease_prevented || item.vaccine_name}</Text>
                        <Text style={styles.upcomingDoseName}>
                          Liều tiêm: <Text style={{ fontWeight: '700' }}>{item.dose_name || `Mũi ${item.dose_order}`}</Text>
                        </Text>
                        <Text style={styles.upcomingDateText}>
                          Ngày khuyến nghị: <Text style={{ color: '#0284C7', fontWeight: '700' }}>{formatVNDate(item.scheduled_date)}</Text>
                        </Text>
                        {canEdit && (
                          <TouchableOpacity
                            style={styles.btnBrandDoseUpcoming}
                            onPress={() => setAddDoseForDisease(item.disease_prevented || item.vaccine_name)}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.btnBrandDoseUpcomingText}>➕ Thêm liều theo hãng vắc-xin</Text>
                          </TouchableOpacity>
                        )}
                      </View>

                      {canEdit && (
                        <View style={styles.upcomingActionCol}>
                          <TouchableOpacity
                            style={styles.btnDoneUpcoming}
                            onPress={() => handleToggleComplete(item)}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.btnDoneUpcomingText}>✓ Đã tiêm</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  </View>
                ))}
              </View>
            )}

            {/* NHẮC NHỞ TIÊM CÚM ĐỊNH KỲ HÀNG NĂM (CHO MỌI ĐỘ TUỔI TỪ 6 THÁNG) */}
            {upcomingYearAnalysis.annualBoosterNeeded && (
              <View style={styles.annualFluCard}>
                <View style={styles.annualFluHeader}>
                  <Text style={styles.annualFluIcon}>🛡️</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.annualFluTitle}>Mũi nhắc định kỳ: Vắc xin Cúm mùa năm nay</Text>
                    <Text style={styles.annualFluDesc}>
                      Khuyến cáo WHO & Bộ Y tế: Người từ 6 tháng tuổi trở lên nên tiêm nhắc vắc xin Cúm 1 mũi mỗi năm để cập nhật chủng virus cúm mới nhất.
                    </Text>
                  </View>
                </View>
                {canEdit && (
                  <TouchableOpacity
                    style={styles.btnRecordFlu}
                    onPress={handleQuickAddFluShot}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.btnRecordFluText}>＋ Ghi nhận đã tiêm Cúm mùa năm nay</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {/* KHI NĂM NAY HOÀN TOÀN KHÔNG CÓ MŨI BẮT BUỘC NÀO (NGƯỜI LỚN HOẶC ĐÃ TIÊM ĐẦY ĐỦ) */}
            {upcomingYearAnalysis.overdue.length === 0 &&
             upcomingYearAnalysis.dueThisMonth.length === 0 &&
             upcomingYearAnalysis.upcomingYear.length === 0 && (
              <View style={styles.allClearCard}>
                <Text style={styles.allClearIcon}>🎉</Text>
                <Text style={styles.allClearTitle}>Hồ sơ tiêm chủng năm nay rất tốt!</Text>
                <Text style={styles.allClearDesc}>
                  Ở mốc {memberAgeInfo?.ageDisplay || 'tuổi hiện tại'}, {memberName} không có mũi tiêm phòng cơ bản nào bị quá hạn.
                </Text>
                <Text style={styles.allClearTip}>
                  💡 <Text style={{ fontWeight: '700' }}>Lời khuyên sức khỏe:</Text> Duy trì tiêm nhắc Cúm mùa hàng năm và tiêm nhắc vắc xin Bạch hầu - Uốn ván (Tdap) mỗi 10 năm một lần.
                </Text>
                {canEdit && (
                  <TouchableOpacity
                    style={styles.btnAddCustomClear}
                    onPress={() => setShowAddCustomModal(true)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.btnAddCustomClearText}>＋ Thêm mũi tiêm ngoài phác đồ</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {/* DANH SÁCH 4: CÁC MŨI ĐÃ HOÀN THÀNH TRONG NĂM NAY */}
            {upcomingYearAnalysis.completedThisYear.length > 0 && (
              <View style={styles.upcomingGroup}>
                <View style={[styles.groupHeadingRow, styles.groupHeadingDone]}>
                  <Text style={styles.groupHeadingIcon}>✅</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.groupHeadingTitleDone}>
                      Đã hoàn thành trong năm ({upcomingYearAnalysis.completedThisYear.length})
                    </Text>
                    <Text style={styles.groupHeadingSubDone}>
                      Các mũi tiêm đã được tiêm trong vòng 12 tháng qua
                    </Text>
                  </View>
                </View>

                {upcomingYearAnalysis.completedThisYear.map((item) => (
                  <View key={item.id} style={[styles.upcomingCard, styles.upcomingCardDone]}>
                    <View style={styles.upcomingCardHeader}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.upcomingVaccineNameDone}>{item.disease_prevented || item.vaccine_name}</Text>
                        <Text style={styles.upcomingDoseName}>
                          Liều: <Text style={{ fontWeight: '700' }}>{item.dose_name || `Mũi ${item.dose_order}`}</Text>
                        </Text>
                        <Text style={styles.upcomingDateDoneText}>
                          ✓ Đã tiêm ngày: <Text style={{ fontWeight: '700', color: '#15803D' }}>{formatVNDate(item.administered_date)}</Text>
                        </Text>
                      </View>
                      {canEdit && (
                        <TouchableOpacity
                          style={styles.btnUndoUpcoming}
                          onPress={() => handleUndoComplete(item)}
                        >
                          <Text style={styles.btnUndoUpcomingText}>Hoàn tác</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {/* BANNER NGUỒN GỐC DỮ LIỆU CHUẨN Y KHOA (ĐẶT Ở CUỐI TRANG) */}
        <View style={styles.sourceBanner}>
          <View style={styles.sourceBannerHeader}>
            <Text style={styles.sourceBannerIcon}>🏛️</Text>
            <Text style={styles.sourceBannerTitle}>Nguồn dữ liệu tiêm chủng chuẩn quốc gia & quốc tế</Text>
          </View>
          <Text style={styles.sourceBannerDesc}>
            • <Text style={{ fontWeight: '700' }}>Bộ Y tế Việt Nam:</Text> Thông tư 52/2025/TT-BYT & QĐ 1575/QĐ-BYT về Tiêm chủng mở rộng (TCMR) quốc gia.{'\n'}
            • <Text style={{ fontWeight: '700' }}>Tổ chức Y tế Thế giới (WHO) & CDC Hoa Kỳ:</Text> Khuyến nghị phác đồ tiêm chủng suốt vòng đời.{'\n'}
            • <Text style={{ fontWeight: '700' }}>Hệ thống Tiêm chủng VNVC & Viện VSDT TW:</Text> Phác đồ vắc xin dịch vụ theo từng nhóm tuổi.
          </Text>
        </View>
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
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#CCFBF1',
  },
  birthDateNoticeCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  birthDateNoticeTitle: { fontSize: 13, fontWeight: '700', color: '#B45309' },
  birthDateNoticeDesc: { fontSize: 11, color: '#92400E', marginTop: 2, lineHeight: 16 },
  btnSetBirthDate: {
    backgroundColor: '#D97706',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  btnSetBirthDateText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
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

  // Main tab switcher
  mainTabNavWrapper: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 14,
    padding: 4,
    marginBottom: 14,
    gap: 6,
  },
  mainTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
    gap: 8,
  },
  mainTabBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  mainTabBtnIcon: {
    fontSize: 20,
    opacity: 0.6,
  },
  mainTabBtnIconActive: {
    opacity: 1,
  },
  mainTabBtnTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  mainTabBtnTitleActive: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0D9488',
  },
  mainTabBtnSub: {
    fontSize: 10,
    color: '#94A3B8',
    marginTop: 1,
  },
  mainTabBtnSubActive: {
    color: '#0F766E',
    fontWeight: '600',
  },
  badgeActionCount: {
    backgroundColor: '#DC2626',
    borderRadius: 10,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  badgeActionCountText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },

  // Age filter tabs for Lifetime schedule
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
    fontSize: 14, fontWeight: '700', color: '#0F172A',
  },
  overviewSub: {
    fontSize: 11, color: '#64748B', marginTop: 1,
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
    fontWeight: '800',
    color: '#0F172A',
  },
  doseItemTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  doseAgeBadgeRow: {
    marginTop: 4,
    marginBottom: 4,
    flexDirection: 'row',
  },
  doseAgeBadge: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignSelf: 'flex-start',
  },
  doseAgeBadgeDone: {
    backgroundColor: '#DCFCE7',
    borderColor: '#86EFAC',
  },
  doseAgeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1E40AF',
  },
  doseAgeBadgeTextDone: {
    color: '#166534',
  },
  doseItemVaccineName: {
    fontSize: 11,
    color: '#475569',
    marginTop: 2,
  },
  doseMetaWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 3,
  },
  doseMetaTag: {
    fontSize: 10,
    color: '#475569',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  doseItemNotes: {
    fontSize: 11,
    color: '#64748B',
    fontStyle: 'italic',
    marginTop: 3,
    lineHeight: 15,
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

  // =====================================================================
  // STYLES DÀNH CHO TAB MŨI TIÊM SẮP TỚI TRONG NĂM (UPCOMING YEAR)
  // =====================================================================
  upcomingYearSection: {
    paddingTop: 2,
  },
  ageProfileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  ageProfileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  ageAvatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ageAvatarIcon: { fontSize: 22 },
  ageProfileInfo: { flex: 1 },
  ageProfileName: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  ageProfileDetail: { fontSize: 12, color: '#64748B', marginTop: 2 },
  ageBadgeRow: { marginTop: 4, flexDirection: 'row' },
  ageCurrentBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  ageCurrentBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#065F46',
  },
  ageStatsRow: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  ageStatItem: { flex: 1, alignItems: 'center' },
  ageStatNum: { fontSize: 16, fontWeight: '800' },
  ageStatLabel: { fontSize: 10, color: '#64748B', marginTop: 2, fontWeight: '500' },
  ageStatDivider: { width: 1, height: 24, backgroundColor: '#E2E8F0' },

  // Group styles
  upcomingGroup: { marginBottom: 14 },
  groupHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 10,
    marginBottom: 8,
    gap: 8,
  },
  groupHeadingIcon: { fontSize: 18 },
  groupHeadingOverdue: { backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA' },
  groupHeadingTitleOverdue: { fontSize: 13, fontWeight: '800', color: '#991B1B' },
  groupHeadingSubOverdue: { fontSize: 11, color: '#B91C1C', marginTop: 2, lineHeight: 15 },

  groupHeadingThisMonth: { backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A' },
  groupHeadingTitleThisMonth: { fontSize: 13, fontWeight: '800', color: '#92400E' },
  groupHeadingSubThisMonth: { fontSize: 11, color: '#B45309', marginTop: 2, lineHeight: 15 },

  groupHeadingUpcoming: { backgroundColor: '#F0F9FF', borderWidth: 1, borderColor: '#BAE6FD' },
  groupHeadingTitleUpcoming: { fontSize: 13, fontWeight: '800', color: '#075985' },
  groupHeadingSubUpcoming: { fontSize: 11, color: '#0369A1', marginTop: 2, lineHeight: 15 },

  groupHeadingDone: { backgroundColor: '#F0FDF4', borderWidth: 1, borderColor: '#BBF7D0' },
  groupHeadingTitleDone: { fontSize: 13, fontWeight: '800', color: '#166534' },
  groupHeadingSubDone: { fontSize: 11, color: '#15803D', marginTop: 2, lineHeight: 15 },

  upcomingCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  upcomingCardOverdue: {
    borderColor: '#FCA5A5',
    backgroundColor: '#FFFDFD',
  },
  upcomingCardThisMonth: {
    borderColor: '#FCD34D',
    backgroundColor: '#FFFFFE',
  },
  upcomingCardDone: {
    borderColor: '#BBF7D0',
    backgroundColor: '#F7FDF9',
  },
  upcomingCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  upcomingStatusTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  tagOverdue: {
    backgroundColor: '#EF4444',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  tagOverdueText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  tagThisMonth: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  tagThisMonthText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  tagUpcoming: {
    backgroundColor: '#0284C7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  tagUpcomingText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  tagAgeGroup: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '600',
  },
  upcomingVaccineName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  upcomingVaccineNameDone: {
    fontSize: 13,
    fontWeight: '700',
    color: '#15803D',
  },
  upcomingDoseName: {
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
  },
  upcomingDateText: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  upcomingDateDoneText: {
    fontSize: 11,
    color: '#16A34A',
    marginTop: 2,
  },
  upcomingActionCol: {
    marginLeft: 10,
    alignItems: 'flex-end',
    gap: 4,
  },
  btnDoneUpcoming: {
    backgroundColor: '#0D9488',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  btnDoneUpcomingText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  btnSkipUpcoming: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  btnSkipUpcomingText: {
    color: '#94A3B8',
    fontSize: 11,
    textDecorationLine: 'underline',
  },
  btnUndoUpcoming: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  btnUndoUpcomingText: {
    color: '#64748B',
    fontSize: 11,
    textDecorationLine: 'underline',
  },

  // Annual Flu Card
  annualFluCard: {
    backgroundColor: '#F0FDFA',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#99F6E4',
    marginBottom: 12,
  },
  annualFluHeader: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  annualFluIcon: { fontSize: 24 },
  annualFluTitle: { fontSize: 13, fontWeight: '800', color: '#0F766E' },
  annualFluDesc: { fontSize: 11, color: '#115E59', marginTop: 2, lineHeight: 16 },
  btnRecordFlu: {
    backgroundColor: '#0D9488',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  btnRecordFluText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },

  // All clear card
  allClearCard: {
    backgroundColor: '#F0FDF4',
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    marginBottom: 12,
  },
  allClearIcon: { fontSize: 40, marginBottom: 8 },
  allClearTitle: { fontSize: 15, fontWeight: '800', color: '#15803D', marginBottom: 4 },
  allClearDesc: { fontSize: 12, color: '#166534', textAlign: 'center', lineHeight: 18, marginBottom: 8 },
  allClearTip: {
    fontSize: 11,
    color: '#14532D',
    backgroundColor: '#DCFCE7',
    padding: 8,
    borderRadius: 8,
    lineHeight: 16,
    marginBottom: 12,
    textAlign: 'center',
  },
  btnAddCustomClear: {
    backgroundColor: '#15803D',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  btnAddCustomClearText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },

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

  // Button Thêm mũi theo hãng & liều lượng cho từng bệnh
  btnAddDoseForDisease: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDFA',
    borderWidth: 1.5,
    borderColor: '#0D9488',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 10,
    marginBottom: 8,
  },
  btnAddDoseForDiseaseLeft: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#0D9488',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  btnAddDoseForDiseasePlus: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 18,
  },
  btnAddDoseForDiseaseContent: {
    flex: 1,
  },
  btnAddDoseForDiseaseTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F766E',
  },
  btnAddDoseForDiseaseSub: {
    fontSize: 11,
    color: '#115E59',
    marginTop: 2,
  },
  btnBrandDoseUpcoming: {
    backgroundColor: '#F0FDFA',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#0D9488',
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  btnBrandDoseUpcomingText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#0D9488',
  },
});
