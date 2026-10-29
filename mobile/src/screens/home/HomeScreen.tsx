import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  Alert,
  Modal,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Header } from '../../components/common/Header';
import { HealthCard } from '../../components/common/HealthCard';
import { Button } from '../../components/common/Button';
import { LoadingState, EmptyState } from '../../components/common/LoadingState';
import { MemberSelectorBar } from '../../components/common/MemberSelectorBar';
import { AIAssistantBubble } from '../../components/common/AIAssistantBubble';
import { ActionMenuModal } from '../../components/common/ActionMenuModal';
import { VitalHistoryCard } from '../../components/vitals/VitalHistoryCard';
import { FamilyModal } from '../family/FamilyModal';
import { AddVitalModal } from '../vitals/AddVitalModal';
import { AddExpenseModal } from '../expenses/AddExpenseModal';
import { ExpensesScreen } from '../expenses/ExpensesScreen';
import { useFamily } from '../../context/FamilyContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { vitalsService } from '../../api/vitals.service';
import { VitalSign } from '../../types';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { MainTabParamList } from '../../types';
import { useSeniorMode } from '../../context/SeniorModeContext';
import { FamilyHealthScoreCard } from '../../components/common/FamilyHealthScoreCard';
import { SymptomCheckerModal } from '../../components/common/SymptomCheckerModal';
import { SOSModal } from '../../components/common/SOSModal';
import { confirmDialog } from '../../utils/confirmDialog';
import { DoctorReportModal } from '../../components/common/DoctorReportModal';
import { ProactiveBriefingCard } from '../../components/ai/ProactiveBriefingCard';
import { VoiceHealthLoggerModal } from '../../components/ai/VoiceHealthLoggerModal';
import { DoctorVisitSummaryModal } from '../../components/ai/DoctorVisitSummaryModal';
import { SmartDynamicGreetingCard } from '../../components/common/SmartDynamicGreetingCard';
import { FamilyHealthRingsCard } from '../../components/common/FamilyHealthRingsCard';
import { VisualPillBoxWidget } from '../../components/common/VisualPillBoxWidget';
import { EmergencyMedicalIDModal } from '../../components/common/EmergencyMedicalIDModal';
import { vaccineService } from '../../api/vaccine.service';
import { remindersService } from '../../api/reminders.service';
import { UpcomingVaccineItem, Reminder } from '../../types';
import { isReminderActiveOnDate } from '../../utils/datetime';

type Props = BottomTabScreenProps<MainTabParamList, 'HomeTab'>;

export const HomeScreen: React.FC<Props> = ({ navigation }) => {
  const { user } = useAuth();
  const { activeMember, refreshFamilies } = useFamily();
  const { showWarning, showSuccess, showError } = useToast();
  const { isSeniorMode, scaleFont } = useSeniorMode();
  const [vitals, setVitals] = useState<VitalSign[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showFamilyModal, setShowFamilyModal] = useState(false);
  const [showAddVitalModal, setShowAddVitalModal] = useState(false);
  const [showAddExpenseModal, setShowAddExpenseModal] = useState(false);
  const [showExpensesModal, setShowExpensesModal] = useState(false);
  const [editingVital, setEditingVital] = useState<VitalSign | null>(null);
  const [showActionsModal, setShowActionsModal] = useState(false);
  const [selectedVitalForActions, setSelectedVitalForActions] = useState<VitalSign | null>(null);

  // Big Update Modals
  const [showSymptomModal, setShowSymptomModal] = useState(false);
  const [showSOSModal, setShowSOSModal] = useState(false);
  const [showDoctorReportModal, setShowDoctorReportModal] = useState(false);
  const [showVoiceLoggerModal, setShowVoiceLoggerModal] = useState(false);
  const [showDoctorVisitSummaryModal, setShowDoctorVisitSummaryModal] = useState(false);
  const [showMedicalIDModal, setShowMedicalIDModal] = useState(false);

  // Widget tiêm chủng sắp đến hạn
  const [upcomingVaccines, setUpcomingVaccines] = useState<UpcomingVaccineItem[]>([]);
  // Danh sách lịch nhắc để tính toán tỷ lệ tuân thủ uống thuốc thực tế
  const [memberReminders, setMemberReminders] = useState<Reminder[]>([]);

  const fetchLatestVitals = useCallback(async () => {
    if (!activeMember?.memberId) return;
    setLoading(true);
    try {
      const data = await vitalsService.getMemberVitalSigns(activeMember.memberId);
      setVitals(data);
    } catch (e) {
      console.warn('Lỗi lấy chỉ số sinh hiệu:', e);
    } finally {
      setLoading(false);
    }
  }, [activeMember]);

  const fetchMemberReminders = useCallback(async () => {
    if (!activeMember?.memberId) {
      setMemberReminders([]);
      return;
    }
    try {
      const data = await remindersService.getMemberReminders(activeMember.memberId);
      setMemberReminders(Array.isArray(data) ? data : []);
    } catch (e) {
      console.warn('Lỗi lấy danh sách lịch nhắc trên HomeScreen:', e);
      setMemberReminders([]);
    }
  }, [activeMember?.memberId]);

  useFocusEffect(
    useCallback(() => {
      fetchLatestVitals();
      fetchMemberReminders();
    }, [fetchLatestVitals, fetchMemberReminders])
  );

  // Lấy mũi tiêm sắp đến của trẻ trong gia đình (cho widget)
  useEffect(() => {
    const fetchUpcomingVaccines = async () => {
      if (!activeMember?.familyId) return;
      try {
        const items = await vaccineService.getUpcomingForFamily(activeMember.familyId);
        // Chỉ hiển thị mũi của thành viên phụ thuộc (is_dependent = true)
        setUpcomingVaccines(items.filter((v) => v.is_dependent));
      } catch {
        setUpcomingVaccines([]);
      }
    };
    fetchUpcomingVaccines();
  }, [activeMember?.familyId]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([
      refreshFamilies(),
      fetchLatestVitals(),
      fetchMemberReminders(),
    ]);
    setRefreshing(false);
  };

  const formatGlucoseState = (state?: string) => {
    if (!state) return undefined;
    switch (state) {
      case 'fasting': return 'Trạng thái: Lúc đói';
      case 'before_meal': return 'Trạng thái: Trước ăn';
      case 'after_meal': return 'Trạng thái: Sau ăn';
      case 'before_sleep': return 'Trạng thái: Trước khi ngủ';
      case 'random': return 'Trạng thái: Bất kỳ';
      case 'other': return 'Trạng thái: Khác';
      default: return `Trạng thái: ${state}`;
    }
  };

  const latestBP = vitals.find((v) => {
    const sys = v.systolic_bp ?? v.systolicBp;
    return sys != null && Number(sys) > 0;
  });

  const latestGlucose = vitals.find((v) => {
    const glu = v.blood_glucose ?? v.bloodGlucose;
    return glu != null && Number(glu) > 0;
  });

  const latestHeartRate = vitals.find((v) => {
    const hr = v.heart_rate ?? v.heartRate;
    return hr != null && Number(hr) > 0;
  });

  const latestTemp = vitals.find((v) => {
    const temp = v.temperature;
    return temp != null && Number(temp) > 0;
  });

  const latestWeight = vitals.find((v) => {
    const w = v.weight;
    return w != null && Number(w) > 0;
  });

  const latestSpO2 = vitals.find((v) => {
    const sp = v.spo2 ?? v.spO2;
    return sp != null && Number(sp) > 0;
  });

  const latestHeight = vitals.find((v) => {
    const h = v.height;
    return h != null && Number(h) > 0;
  });

  const latestCustom = vitals.find((v) => {
    const c = v.custom_vital_name || (v as any).customVitalName;
    return !!c;
  });

  const hasAnyVital = Boolean(
    latestBP || latestGlucose || latestHeartRate || latestTemp || latestWeight || latestSpO2 || latestHeight || latestCustom
  );

  const compositeLatestVital: VitalSign | null = vitals.length > 0 ? {
    id: vitals[0].id,
    warningLevel: vitals[0].warning_level || vitals[0].warningLevel || 'normal',
    systolic_bp: latestBP?.systolic_bp ?? latestBP?.systolicBp,
    diastolic_bp: latestBP?.diastolic_bp ?? latestBP?.diastolicBp,
    blood_glucose: latestGlucose?.blood_glucose ?? latestGlucose?.bloodGlucose,
    glucose_state: latestGlucose?.glucose_state ?? latestGlucose?.glucoseState,
    heart_rate: latestHeartRate?.heart_rate ?? latestHeartRate?.heartRate,
    temperature: latestTemp?.temperature,
    weight: latestWeight?.weight,
    height: latestHeight?.height,
    bmi: latestWeight?.bmi ?? vitals[0].bmi,
    spo2: latestSpO2?.spo2 ?? latestSpO2?.spO2,
    custom_vital_name: latestCustom?.custom_vital_name ?? (latestCustom as any)?.customVitalName,
    custom_vital_value: latestCustom?.custom_vital_value ?? (latestCustom as any)?.customVitalValue,
    measured_at: vitals[0].measured_at || vitals[0].measuredAt,
  } : null;

  const handleOpenVitalMenu = (vital: VitalSign) => {
    setSelectedVitalForActions(vital);
    setShowActionsModal(true);
  };

  const handleEditVital = () => {
    if (!selectedVitalForActions) return;
    setEditingVital(selectedVitalForActions);
    setShowActionsModal(false);
    setShowAddVitalModal(true);
  };

  const handleDeleteVital = () => {
    if (!selectedVitalForActions) return;
    const target = selectedVitalForActions;
    setShowActionsModal(false);

    confirmDialog(
      'Xác nhận xóa',
      'Bạn có chắc chắn muốn xóa bản ghi sinh hiệu này không?',
      async () => {
        try {
          await vitalsService.deleteVitalSign(target.id);
          showSuccess('Đã xóa bản ghi sinh hiệu thành công!');
          fetchLatestVitals();
        } catch (e: any) {
          showError(e?.response?.data?.message || 'Không thể xóa bản ghi sinh hiệu.');
        }
      },
      'Xóa'
    );
  };

  // 1. Tính tỷ lệ tuân thủ uống thuốc từ dữ liệu hoàn thành lịch nhắc uống thuốc
  const adherenceScore = useMemo(() => {
    // Lọc các lịch nhắc loại uống thuốc ('medication') đang hoạt động của thành viên
    const medReminders = memberReminders.filter(
      (r) => r.reminder_type === 'medication' && r.is_active !== false
    );

    // Nếu thành viên không có lịch nhắc uống thuốc nào, mặc định 100% (không có thuốc nợ/bỏ lỡ)
    if (medReminders.length === 0) {
      return 100;
    }

    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const nowHHmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    let totalDueToday = 0;
    let totalCompletedToday = 0;

    for (const rem of medReminders) {
      if (!isReminderActiveOnDate(rem, now)) continue;
      const times = rem.reminder_times || [];

      for (const timeStr of times) {
        const shortTime = timeStr.length >= 5 ? timeStr.substring(0, 5) : timeStr;
        if (shortTime <= nowHHmm) {
          totalDueToday++;
        }

        const isCompleted = (rem.recent_logs || []).some((log) => {
          if (log.status !== 'completed') return false;
          const logTime = log.scheduled_time || log.action_time || '';
          return (
            logTime.includes(todayStr) &&
            (logTime.includes(shortTime) || shortTime.startsWith(logTime.substring(11, 16)))
          );
        });

        if (isCompleted) {
          totalCompletedToday++;
        }
      }
    }

    // Nếu trong ngày hôm nay đã có cữ thuốc đến hạn uống
    if (totalDueToday > 0) {
      const todayRate = Math.round((totalCompletedToday / totalDueToday) * 100);
      return Math.min(100, Math.max(0, todayRate));
    }

    // Nếu người dùng đã uống sớm cữ thuốc hôm nay
    if (totalCompletedToday > 0) {
      return 100;
    }

    // Nếu chưa tới cữ uống đầu tiên trong ngày (sáng sớm trước giờ uống):
    // Đọc tỷ lệ hoàn thành từ lịch sử 7 ngày gần nhất
    let pastTotal = 0;
    let pastCompleted = 0;
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    for (const rem of medReminders) {
      for (const log of rem.recent_logs || []) {
        const logDate = new Date(log.action_time || log.scheduled_time || '');
        if (isNaN(logDate.getTime()) || logDate < sevenDaysAgo) continue;
        pastTotal++;
        if (log.status === 'completed') {
          pastCompleted++;
        }
      }
    }

    if (pastTotal > 0) {
      return Math.min(100, Math.max(0, Math.round((pastCompleted / pastTotal) * 100)));
    }

    return 100;
  }, [memberReminders]);

  // 2. Tính điểm độ ổn định sinh hiệu
  const vitalsScore = useMemo(() => {
    if (vitals.length === 0) return 75;
    let normalCount = 0;
    let checkedCount = 0;
    if (latestBP) {
      checkedCount++;
      const sys = Number(latestBP.systolic_bp ?? latestBP.systolicBp);
      const dia = Number(latestBP.diastolic_bp ?? latestBP.diastolicBp);
      if (sys >= 90 && sys <= 135 && dia >= 60 && dia <= 88) normalCount++;
    }
    if (latestGlucose) {
      checkedCount++;
      const glu = Number(latestGlucose.blood_glucose ?? latestGlucose.bloodGlucose);
      if (glu >= 3.9 && glu <= 7.2) normalCount++;
    }
    if (latestHeartRate) {
      checkedCount++;
      const hr = Number(latestHeartRate.heart_rate ?? latestHeartRate.heartRate);
      if (hr >= 60 && hr <= 100) normalCount++;
    }
    if (latestTemp) {
      checkedCount++;
      const temp = Number(latestTemp.temperature);
      if (temp >= 36.1 && temp <= 37.5) normalCount++;
    }
    if (checkedCount === 0) return 85;
    return Math.round((normalCount / checkedCount) * 25 + 75);
  }, [vitals, latestBP, latestGlucose, latestHeartRate, latestTemp]);

  // 3. Tính điểm tiêm chủng & khám định kỳ
  const vaccineScore = useMemo(() => {
    if (upcomingVaccines.length === 0) return 100;
    const now = new Date();
    const overdue = upcomingVaccines.some((v) => new Date(v.scheduled_date) < now);
    return overdue ? 75 : 95;
  }, [upcomingVaccines]);

  // 4. Điểm tổng hợp sức khỏe & Xếp hạng
  const overallScore = useMemo(() => {
    return Math.round(vitalsScore * 0.35 + adherenceScore * 0.45 + vaccineScore * 0.2);
  }, [vitalsScore, adherenceScore, vaccineScore]);

  const healthGrade = useMemo(() => {
    if (overallScore >= 85) return 'Xuất sắc';
    if (overallScore >= 70) return 'Tốt';
    if (overallScore >= 50) return 'Cần chú ý';
    return 'Nguy cơ';
  }, [overallScore]);

  return (
    <View style={styles.container}>
      <Header
        title="Family Health"
        subtitle="Tổng quan sức khỏe gia đình"
        showMemberSelector
        onMemberSelectorPress={() => setShowFamilyModal(true)}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
      >
        {/* LỜI CHÀO ĐỘNG & THAO TÁC KHẨN CẤP THẾ HỆ 4.0 */}
        <SmartDynamicGreetingCard
          userName={user?.full_name || activeMember?.displayName || 'Bạn'}
          activeMemberName={activeMember?.displayName}
          onOpenVoiceAI={() => setShowVoiceLoggerModal(true)}
          onOpenQuickVitals={() => {
            setEditingVital(null);
            setShowAddVitalModal(true);
          }}
          onOpenSOS={() => setShowSOSModal(true)}
          onOpenMedicalID={() => setShowMedicalIDModal(true)}
        />

        {/* Thanh chọn nhanh thành viên gia đình */}
        <MemberSelectorBar style={{ marginBottom: spacing.sm }} />

        {/* 3 VÒNG TRÒN SINH LỰC APPLE HEALTH (VITALITY RINGS 4.0) */}
        <FamilyHealthRingsCard
          vitalsScore={vitalsScore}
          adherenceScore={adherenceScore}
          vaccineScore={vaccineScore}
          overallScore={overallScore}
          grade={healthGrade}
          onPressDetails={() => setShowDoctorVisitSummaryModal(true)}
        />

        {/* HỘP THUỐC ĐIỆN TỬ THỊ GIÁC (VISUAL PILL-BOX WIDGET) */}
        <VisualPillBoxWidget
          memberName={activeMember?.displayName || 'Gia đình'}
          onNavigateToReminders={() => navigation.navigate('RemindersTab')}
        />

        {/* BÁO CÁO & DỰ BÁO SỨC KHỎE AI TỰ ĐỘNG (AUTONOMOUS BRIEFING BANNER) */}
        <ProactiveBriefingCard
          memberId={activeMember?.memberId}
          memberName={activeMember?.displayName}
          onOpenVoiceLogger={() => setShowVoiceLoggerModal(true)}
          onOpenDoctorSummary={() => setShowDoctorVisitSummaryModal(true)}
        />

        {/* ĐIỂM SỨC KHỎE GIA ĐÌNH (APPLE HEALTH INDEX WIDGET) */}
        <FamilyHealthScoreCard
          familyId={activeMember?.familyId}
          onPressDetails={() => setShowDoctorVisitSummaryModal(true)}
        />

        {/* Trợ lý AI Cảnh báo Sức khỏe Chủ động */}
        <AIAssistantBubble
          memberName={activeMember?.displayName || 'Thành viên'}
          latestVital={compositeLatestVital}
          onNavigateToChat={() => navigation.navigate('AITab')}
          onRecordVital={() => {
            setEditingVital(null);
            setShowAddVitalModal(true);
          }}
        />

        {/* Lối tắt hành động nhanh */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { fontSize: scaleFont(16) }]}>Hành động nhanh</Text>
        </View>
        <View style={styles.actionGrid}>
          {/* Ghi nhận AI Bằng Giọng nói / Tự nhiên */}
          <TouchableOpacity style={styles.actionItem} onPress={() => setShowVoiceLoggerModal(true)}>
            <View style={[styles.actionIconCircle, { backgroundColor: '#EEF2FF' }]}>
              <Text style={styles.actionSymbol}>🎙️</Text>
            </View>
            <Text style={[styles.actionLabel, { fontSize: scaleFont(11) }]}>Nhập bằng AI</Text>
          </TouchableOpacity>

          {/* Sàng lọc triệu chứng Ada Health */}
          <TouchableOpacity style={styles.actionItem} onPress={() => setShowSymptomModal(true)}>
            <View style={[styles.actionIconCircle, { backgroundColor: '#FEE2E2' }]}>
              <Text style={styles.actionSymbol}>🩺</Text>
            </View>
            <Text style={[styles.actionLabel, { fontSize: scaleFont(11) }]}>Khám bệnh AI</Text>
          </TouchableOpacity>

          {/* Bản tóm tắt cho Bác sĩ */}
          <TouchableOpacity style={styles.actionItem} onPress={() => setShowDoctorVisitSummaryModal(true)}>
            <View style={[styles.actionIconCircle, { backgroundColor: '#E0F2FE' }]}>
              <Text style={styles.actionSymbol}>📄</Text>
            </View>
            <Text style={[styles.actionLabel, { fontSize: scaleFont(11) }]}>Tóm tắt BS</Text>
          </TouchableOpacity>

          {/* Ghi nhận & Thống kê chi phí y tế */}
          <TouchableOpacity style={styles.actionItem} onPress={() => setShowExpensesModal(true)}>
            <View style={[styles.actionIconCircle, { backgroundColor: '#DCFCE7' }]}>
              <Text style={styles.actionSymbol}>💳</Text>
            </View>
            <Text style={[styles.actionLabel, { fontSize: scaleFont(11) }]}>Chi phí</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionItem}
            onPress={() => {
              setEditingVital(null);
              setShowAddVitalModal(true);
            }}
          >
            <View style={[styles.actionIconCircle, { backgroundColor: colors.primaryLight }]}>
              <Text style={styles.actionSymbol}>🩸</Text>
            </View>
            <Text style={[styles.actionLabel, { fontSize: scaleFont(11) }]}>Đo sinh hiệu</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionItem} onPress={() => navigation.navigate('RemindersTab')}>
            <View style={[styles.actionIconCircle, { backgroundColor: '#FEF3C7' }]}>
              <Text style={styles.actionSymbol}>⏰</Text>
            </View>
            <Text style={[styles.actionLabel, { fontSize: scaleFont(11) }]}>Lịch nhắc</Text>
          </TouchableOpacity>
        </View>


        {/* WIDGET TIÊM CHỦNG SẬP ĐẾN HẠN (chỉ hiển khi có mũi sắp đến trong 30 ngày) */}
        {upcomingVaccines.length > 0 && (
          <TouchableOpacity
            style={styles.vaccineWidget}
            onPress={() => navigation.navigate('RemindersTab')}
            activeOpacity={0.85}
          >
            <View style={styles.vaccineWidgetHeader}>
              <Text style={styles.vaccineWidgetIcon}>💉</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.vaccineWidgetTitle}>Các mũi cần tiêm trong thời gian tới</Text>
                <Text style={styles.vaccineWidgetSub}>
                  {upcomingVaccines.length} mũi tiêm theo dõi theo độ tuổi
                </Text>
              </View>
              <Text style={styles.vaccineWidgetArrow}>›</Text>
            </View>
            {upcomingVaccines.slice(0, 2).map((v) => {
              const displayDate = v.scheduled_date
                ? (v.scheduled_date.includes('T') ? v.scheduled_date.split('T')[0].split('-').reverse().join('/') : v.scheduled_date.split('-').reverse().join('/'))
                : 'Theo hẹn';
              return (
                <View key={v.id} style={[
                  styles.vaccineWidgetRow,
                  v.status === 'overdue' && styles.vaccineWidgetRowOverdue,
                ]}>
                  <View style={styles.vaccineWidgetRowLeft}>
                    <Text style={styles.vaccineWidgetRowName} numberOfLines={1}>{v.vaccine_name}</Text>
                    <Text style={styles.vaccineWidgetRowMember}>🛡️ {v.member_name}</Text>
                  </View>
                  <View style={[
                    styles.vaccineWidgetRowBadge,
                    v.status === 'overdue' && styles.vaccineWidgetRowBadgeOverdue,
                  ]}>
                    <Text style={[
                      styles.vaccineWidgetRowBadgeText,
                      v.status === 'overdue' && styles.vaccineWidgetRowBadgeTextOverdue,
                    ]}>
                      {v.status === 'overdue' ? 'Cần tiêm sớm' : displayDate}
                    </Text>
                  </View>
                </View>
              );
            })}
            {upcomingVaccines.length > 2 && (
              <Text style={styles.vaccineWidgetMore}>+{upcomingVaccines.length - 2} mũi khác → Xem sổ tiêm chủng</Text>
            )}
          </TouchableOpacity>
        )}

        {/* Tóm tắt Sinh hiệu Mới nhất */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { fontSize: scaleFont(16) }]}>Sinh hiệu ghi nhận gần nhất</Text>
          <TouchableOpacity onPress={() => navigation.navigate('VitalsTab')}>
            <Text style={[styles.linkText, { fontSize: scaleFont(12) }]}>Xem tất cả ›</Text>
          </TouchableOpacity>
        </View>

        {loading && !refreshing ? (
          <LoadingState message="Đang tải chỉ số sinh hiệu..." />
        ) : vitals.length === 0 ? (
          <EmptyState
            title="Chưa có dữ liệu sinh hiệu"
            description="Hãy ghi nhận các chỉ số như Huyết áp, Đường huyết, Nhịp tim để AI theo dõi sức khỏe."
            actionTitle="+ Nhập chỉ số ngay"
            onAction={() => {
              setEditingVital(null);
              setShowAddVitalModal(true);
            }}
          />
        ) : (
          <View style={{ marginTop: spacing.xs }}>
            {vitals.slice(0, 3).map((item) => (
              <VitalHistoryCard
                key={item.id}
                item={item}
                onOpenMenu={handleOpenVitalMenu}
                onPressCard={(vital) => {
                  setEditingVital(vital);
                  setShowAddVitalModal(true);
                }}
              />
            ))}
          </View>
        )}
      </ScrollView>

      {/* Modals */}
      <FamilyModal visible={showFamilyModal} onClose={() => setShowFamilyModal(false)} />

      <AddVitalModal
        visible={showAddVitalModal}
        initialData={editingVital}
        onClose={() => {
          setShowAddVitalModal(false);
          setEditingVital(null);
        }}
        onSuccess={() => {
          setEditingVital(null);
          fetchLatestVitals();
        }}
      />

      <AddExpenseModal
        visible={showAddExpenseModal}
        onClose={() => setShowAddExpenseModal(false)}
        onSuccess={() => fetchLatestVitals()}
      />

      <Modal
        visible={showExpensesModal}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setShowExpensesModal(false)}
      >
        <ExpensesScreen onClose={() => setShowExpensesModal(false)} />
      </Modal>

      <ActionMenuModal
        visible={showActionsModal}
        onClose={() => setShowActionsModal(false)}
        title="Tùy chọn sinh hiệu"
        actions={[
          {
            label: 'Chỉnh sửa chỉ số',
            icon: '✏️',
            onPress: handleEditVital,
          },
          {
            label: 'Xóa bản ghi này',
            icon: '🗑️',
            style: 'destructive',
            onPress: handleDeleteVital,
          },
        ]}
      />

      {/* BIG UPDATE MODALS */}
      <SymptomCheckerModal
        visible={showSymptomModal}
        onClose={() => setShowSymptomModal(false)}
        onOpenChatWithIntent={(q) => navigation.navigate('AITab')}
      />

      <SOSModal
        visible={showSOSModal}
        onClose={() => setShowSOSModal(false)}
        familyId={activeMember?.familyId}
        memberId={activeMember?.memberId}
        memberName={activeMember?.displayName}
      />

      <DoctorReportModal
        visible={showDoctorReportModal}
        onClose={() => setShowDoctorReportModal(false)}
        memberId={activeMember?.memberId}
        memberName={activeMember?.displayName}
      />

      {/* AI AUTOMATION BIG UPDATE MODALS */}
      <VoiceHealthLoggerModal
        visible={showVoiceLoggerModal}
        onClose={() => setShowVoiceLoggerModal(false)}
        memberId={activeMember?.memberId}
        memberName={activeMember?.displayName}
        onSuccess={() => {
          fetchLatestVitals();
        }}
      />

      <DoctorVisitSummaryModal
        visible={showDoctorVisitSummaryModal}
        onClose={() => setShowDoctorVisitSummaryModal(false)}
        memberId={activeMember?.memberId}
        memberName={activeMember?.displayName}
      />

      {/* THẺ HỘ CHIẾU Y TẾ KHẨN CẤP (EMERGENCY MEDICAL ID 4.0) */}
      <EmergencyMedicalIDModal
        visible={showMedicalIDModal}
        onClose={() => setShowMedicalIDModal(false)}
        memberName={activeMember?.displayName || user?.full_name || 'Chủ hộ'}
        relationship={activeMember?.relationship || activeMember?.role || 'Chủ tài khoản'}
        bloodType="O+"
        allergies="Không có tiền sử dị ứng thuốc nghiêm trọng"
        underlyingConditions="Theo dõi huyết áp định kỳ"
        emergencyContactName="Trung tâm Cấp cứu 115"
        emergencyContactPhone="115"
      />

      {/* Floating SOS Quick Button (Life360) */}
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => setShowSOSModal(true)}
        style={styles.floatingSosBtn}
      >
        <Text style={styles.floatingSosIcon}>🚨</Text>
        <Text style={styles.floatingSosText}>SOS</Text>
      </TouchableOpacity>
    </View>
  );
};


const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    padding: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: spacing.sm,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  linkText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },
  actionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: spacing.sm,
    marginBottom: spacing.md,
  },
  actionItem: {
    width: '31%',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.sm,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.soft,
  },
  actionIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  actionSymbol: {
    fontSize: 20,
  },
  actionLabel: {
    ...typography.caption,
    color: colors.textPrimary,
    fontSize: 11,
    textAlign: 'center',
  },
  vitalsSummaryGrid: {
    marginTop: spacing.xs,
  },

  floatingSosBtn: {
    position: 'absolute',
    bottom: 24,
    right: 20,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#DC2626',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#DC2626',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 8,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    zIndex: 999,
  },
  floatingSosIcon: {
    fontSize: 18,
  },
  floatingSosText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 11,
    letterSpacing: 1,
    marginTop: -2,
  },

  // Vaccine upcoming widget
  vaccineWidget: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: spacing.md,
    borderWidth: 1.5,
    borderColor: '#0D9488',
    shadowColor: '#0D9488',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 3,
  },
  vaccineWidgetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    gap: 10,
  },
  vaccineWidgetIcon: {
    fontSize: 26,
  },
  vaccineWidgetTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  vaccineWidgetSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  vaccineWidgetArrow: {
    fontSize: 22,
    color: '#0D9488',
    fontWeight: '700',
  },
  vaccineWidgetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F0FDF4',
    borderRadius: 10,
    padding: 9,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#DCFCE7',
  },
  vaccineWidgetRowOverdue: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  vaccineWidgetRowLeft: {
    flex: 1,
    marginRight: 8,
  },
  vaccineWidgetRowName: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
  },
  vaccineWidgetRowMember: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 1,
  },
  vaccineWidgetRowBadge: {
    backgroundColor: '#DCFCE7',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  vaccineWidgetRowBadgeOverdue: {
    backgroundColor: '#FEE2E2',
  },
  vaccineWidgetRowBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#15803D',
  },
  vaccineWidgetRowBadgeTextOverdue: {
    color: '#B91C1C',
  },
  vaccineWidgetMore: {
    fontSize: 11,
    color: '#0D9488',
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 4,
  },
});

