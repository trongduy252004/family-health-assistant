import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  Modal,
  Image,
  TouchableWithoutFeedback,
  Alert,
} from 'react-native';
import { navigate } from '../../navigation/navigationRef';
import { useFocusEffect } from '@react-navigation/native';
import { Header } from '../../components/common/Header';
import { LoadingState, EmptyState } from '../../components/common/LoadingState';
import { MemberSelectorBar } from '../../components/common/MemberSelectorBar';
import { VitalHistoryCard } from '../../components/vitals/VitalHistoryCard';
import { FamilyModal } from '../family/FamilyModal';
import { AddVitalModal } from '../vitals/AddVitalModal';
import { AddExpenseModal } from '../expenses/AddExpenseModal';
import { ExpensesScreen } from '../expenses/ExpensesScreen';
import { useFamily } from '../../context/FamilyContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useNotifications } from '../../context/NotificationContext';
import { vitalsService } from '../../api/vitals.service';
import { VitalSign, MainTabParamList, UpcomingVaccineItem, Reminder } from '../../types';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { useSeniorMode } from '../../context/SeniorModeContext';
import { SymptomCheckerModal } from '../../components/common/SymptomCheckerModal';
import { SOSModal } from '../../components/common/SOSModal';
import { SOSHoldingOverlay } from '../../components/common/SOSHoldingOverlay';
import { startHoldVibration, stopHoldVibration, executeEmergencySOS } from '../../utils/sosHelper';
import { confirmDialog } from '../../utils/confirmDialog';
import { DoctorReportModal } from '../../components/common/DoctorReportModal';
import { VoiceHealthLoggerModal } from '../../components/ai/VoiceHealthLoggerModal';
import { DoctorVisitSummaryModal } from '../../components/ai/DoctorVisitSummaryModal';
import { EmergencyMedicalIDModal } from '../../components/common/EmergencyMedicalIDModal';
import { AddInsuranceModal } from '../expenses/AddInsuranceModal';
import { insuranceService } from '../../api/insurance.service';
import { HealthInsurance } from '../../types';
import { vaccineService } from '../../api/vaccine.service';
import { remindersService } from '../../api/reminders.service';
import { isReminderActiveOnDate, formatDateVN } from '../../utils/datetime';
import { VitalsTrendInsightCard } from '../../components/insights/VitalsTrendInsightCard';
import { AdherenceReportCard } from '../../components/insights/AdherenceReportCard';

import { AppIcon, withIcons } from '../../components/common/AppIcon';
type Props = BottomTabScreenProps<MainTabParamList, 'HomeTab'>;

export const HomeScreen: React.FC<Props> = ({ navigation }) => {
  const { user } = useAuth();
  const { activeMember, selfMember, families, refreshFamilies, canOperateActiveMember } = useFamily();
  const { showSuccess, showError } = useToast();
  const { scaleFont } = useSeniorMode();
  const { addAppNotification } = useNotifications();
  const [vitals, setVitals] = useState<VitalSign[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showFamilyModal, setShowFamilyModal] = useState(false);
  const [showAddVitalModal, setShowAddVitalModal] = useState(false);
  const [showAddExpenseModal, setShowAddExpenseModal] = useState(false);
  const [showExpensesModal, setShowExpensesModal] = useState(false);
  const [editingVital, setEditingVital] = useState<VitalSign | null>(null);

  // Tiện ích chuyên sâu (Mở theo nhu cầu, không bày tràn lan trên trang chủ)
  const [showSymptomModal, setShowSymptomModal] = useState(false);
  const [showSOSModal, setShowSOSModal] = useState(false);
  const [showDoctorReportModal, setShowDoctorReportModal] = useState(false);
  const [showVoiceLoggerModal, setShowVoiceLoggerModal] = useState(false);
  const [showDoctorVisitSummaryModal, setShowDoctorVisitSummaryModal] = useState(false);
  const [showMedicalIDModal, setShowMedicalIDModal] = useState(false);

  // Trạng thái nhấn giữ nút SOS 2-3s kèm hiệu ứng rung & hiển thị đếm ngược
  const [holdingSOS, setHoldingSOS] = useState(false);
  const [sosProgress, setSosProgress] = useState(0);
  const [sosCountdown, setSosCountdown] = useState(3);
  const [sosTriggered, setSosTriggered] = useState(false);
  const holdStartTimeRef = useRef<number>(0);
  const holdIntervalRef = useRef<any>(null);

  const handleSOSPressIn = () => {
    holdStartTimeRef.current = Date.now();
    setHoldingSOS(true);
    setSosProgress(0);
    setSosCountdown(3);
    setSosTriggered(false);

    startHoldVibration();

    const HOLD_DURATION = 2500; // 2.5 giây
    const INTERVAL_STEP = 50;

    holdIntervalRef.current = setInterval(() => {
      const elapsed = Date.now() - holdStartTimeRef.current;
      const progressRatio = Math.min(1, elapsed / HOLD_DURATION);
      setSosProgress(progressRatio);

      const remainingSecs = Math.max(1, Math.ceil((HOLD_DURATION - elapsed) / 1000));
      setSosCountdown(remainingSecs);

      if (elapsed >= HOLD_DURATION) {
        if (holdIntervalRef.current) {
          clearInterval(holdIntervalRef.current);
          holdIntervalRef.current = null;
        }
        triggerFinalSOS();
      }
    }, INTERVAL_STEP);
  };

  const handleSOSPressOut = () => {
    stopHoldVibration();
    if (holdIntervalRef.current) {
      clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
    const elapsed = Date.now() - holdStartTimeRef.current;
    setHoldingSOS(false);

    // Nếu nhấp nhanh dưới 400ms -> mở hộp thoại SOS bình thường
    if (elapsed < 400 && !sosTriggered) {
      setShowSOSModal(true);
    }
  };

  const triggerFinalSOS = async () => {
    setSosTriggered(true);
    stopHoldVibration();

    try {
      await executeEmergencySOS({
        familyId: activeMember?.familyId,
        memberId: activeMember?.memberId,
        senderName: activeMember?.displayName || user?.full_name,
        user,
        families,
        addAppNotification,
      });
      showSuccess('Đã gửi vị trí khẩn cấp & kích hoạt cuộc gọi người thân!');
    } catch (e) {
      console.warn('Lỗi kích hoạt SOS:', e);
      showError('Không thể kích hoạt SOS. Đang kết nối 115...');
    }

    setTimeout(() => {
      setHoldingSOS(false);
      setSosTriggered(false);
    }, 1800);
  };

  // Thẻ Bảo hiểm Y tế (BHYT) đã lưu
  const [insurance, setInsurance] = useState<HealthInsurance | null>(null);
  const [showInsuranceImageModal, setShowInsuranceImageModal] = useState(false);
  const [showAddInsuranceModal, setShowAddInsuranceModal] = useState(false);
  const [autoOpenInsuranceCamera, setAutoOpenInsuranceCamera] = useState(false);
  const [showConfirmUpdateModal, setShowConfirmUpdateModal] = useState(false);

  const [upcomingVaccines, setUpcomingVaccines] = useState<UpcomingVaccineItem[]>([]);
  const [memberReminders, setMemberReminders] = useState<Reminder[]>([]);

  const targetInsuranceMemberId = activeMember?.memberId || selfMember?.member_id;

  const fetchInsurance = useCallback(async () => {
    if (!targetInsuranceMemberId) {
      setInsurance(null);
      return;
    }
    try {
      const data = await insuranceService.getMemberInsurance(targetInsuranceMemberId);
      setInsurance(data);
    } catch (e) {
      console.warn('Lỗi lấy BHYT trên HomeScreen:', e);
      setInsurance(null);
    }
  }, [targetInsuranceMemberId]);

  const handlePressMedicalCard = () => {
    if (insurance?.card_image_url) {
      setShowInsuranceImageModal(true);
    } else {
      setShowConfirmUpdateModal(true);
    }
  };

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
      fetchInsurance();
    }, [fetchLatestVitals, fetchMemberReminders, fetchInsurance])
  );

  useEffect(() => {
    const fetchUpcomingVaccines = async () => {
      if (!activeMember?.familyId) return;
      try {
        const items = await vaccineService.getUpcomingForFamily(activeMember.familyId);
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
      fetchInsurance(),
    ]);
    setRefreshing(false);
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

  const latestVitalWarning = vitals[0]?.warning_level || vitals[0]?.warningLevel || 'normal';

  const handleDeleteVital = (target: VitalSign) => {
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

  // Lịch nhắc hoạt động trong ngày hôm nay của thành viên đang chọn
  const todayReminders = useMemo(() => {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return memberReminders
      .filter((r) => r.is_active !== false && isReminderActiveOnDate(r, now))
      .map((r) => {
        const times = (r.reminder_times || []).map((t) => (t.length >= 5 ? t.substring(0, 5) : t));
        const isCompletedToday = (r.recent_logs || []).some((log) => {
          const logTime = log.scheduled_time || log.action_time || '';
          return log.status === 'completed' && logTime.includes(todayStr);
        });
        return {
          ...r,
          formattedTimes: times.join(', ') || '08:00',
          isCompletedToday,
        };
      });
  }, [memberReminders]);

  // Tính tỷ lệ tuân thủ uống thuốc thực tế
  const adherenceScore = useMemo(() => {
    const medReminders = memberReminders.filter(
      (r) => r.reminder_type === 'medication' && r.is_active !== false
    );
    if (medReminders.length === 0) return 100;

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
        if (shortTime <= nowHHmm) totalDueToday++;
        const isCompleted = (rem.recent_logs || []).some((log) => {
          if (log.status !== 'completed') return false;
          const logTime = log.scheduled_time || log.action_time || '';
          return (
            logTime.includes(todayStr) &&
            (logTime.includes(shortTime) || shortTime.startsWith(logTime.substring(11, 16)))
          );
        });
        if (isCompleted) totalCompletedToday++;
      }
    }

    if (totalDueToday > 0) {
      return Math.min(100, Math.max(0, Math.round((totalCompletedToday / totalDueToday) * 100)));
    }
    if (totalCompletedToday > 0) return 100;

    let pastTotal = 0;
    let pastCompleted = 0;
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    for (const rem of medReminders) {
      for (const log of rem.recent_logs || []) {
        const logDate = new Date(log.action_time || log.scheduled_time || '');
        if (isNaN(logDate.getTime()) || logDate < sevenDaysAgo) continue;
        pastTotal++;
        if (log.status === 'completed') pastCompleted++;
      }
    }
    if (pastTotal > 0) {
      return Math.min(100, Math.max(0, Math.round((pastCompleted / pastTotal) * 100)));
    }
    return 100;
  }, [memberReminders]);

  const vitalsScore = useMemo(() => {
    if (vitals.length === 0) return 80;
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

  const vaccineScore = useMemo(() => {
    if (upcomingVaccines.length === 0) return 100;
    const now = new Date();
    const overdue = upcomingVaccines.some((v) => new Date(v.scheduled_date) < now);
    return overdue ? 75 : 95;
  }, [upcomingVaccines]);

  const overallScore = useMemo(() => {
    return Math.round(vitalsScore * 0.4 + adherenceScore * 0.4 + vaccineScore * 0.2);
  }, [vitalsScore, adherenceScore, vaccineScore]);

  const healthGrade = useMemo(() => {
    if (overallScore >= 85) return { label: 'Rất tốt', color: '#059669', bg: '#DCFCE7' };
    if (overallScore >= 70) return { label: 'Ổn định', color: '#0284C7', bg: '#E0F2FE' };
    return { label: 'Cần theo dõi', color: '#D97706', bg: '#FEF3C7' };
  }, [overallScore]);

  const bpText = latestBP
    ? `${latestBP.systolic_bp ?? latestBP.systolicBp}/${latestBP.diastolic_bp ?? latestBP.diastolicBp}`
    : '--/--';
  const hrOrGluText = latestHeartRate
    ? `${latestHeartRate.heart_rate ?? latestHeartRate.heartRate} bpm`
    : latestGlucose
    ? `${latestGlucose.blood_glucose ?? latestGlucose.bloodGlucose} mmol/L`
    : '--';
  const completedTodayCount = todayReminders.filter((r) => r.isCompletedToday).length;

  return (
    <View style={styles.container}>
      <Header
        title="Family Health"
        showMemberSelector
        onMemberSelectorPress={() => setShowFamilyModal(true)}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Thanh chọn thành viên gia đình */}
        <MemberSelectorBar style={{ marginBottom: spacing.sm }} />

        {/* 2. Thẻ Tổng quan Sức khỏe Thành viên (Gọn gàng, tập trung thông tin cốt lõi) */}
        <View style={styles.overviewCard}>
          <View style={styles.overviewTopRow}>
            <View style={styles.overviewMemberAvatarCircle}>
              {((activeMember as any)?.avatar_url || (user as any)?.avatar_url) ? (
                <Image
                  source={{ uri: (activeMember as any)?.avatar_url || (user as any)?.avatar_url }}
                  style={styles.overviewMemberAvatarImg}
                />
              ) : (
                <Text style={styles.overviewMemberAvatarLetter}>
                  {(activeMember?.displayName || user?.full_name || 'T').trim().charAt(0).toUpperCase()}
                </Text>
              )}
            </View>
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={[styles.memberLabel, { fontSize: scaleFont(12) }]}>
                Hồ sơ đang theo dõi
              </Text>
              <Text style={[styles.memberName, { fontSize: scaleFont(18) }]} numberOfLines={1}>
                {activeMember?.displayName || user?.full_name || 'Thành viên'}
              </Text>
            </View>

            <View style={styles.overviewBadges}>
              <TouchableOpacity
                style={[styles.scoreBadge, { backgroundColor: healthGrade.bg }]}
                onPress={() => setShowDoctorVisitSummaryModal(true)}
                activeOpacity={0.8}
              >
                <Text style={[styles.scoreValue, { color: healthGrade.color }]}>
                  {overallScore}đ • {withIcons(healthGrade.label)}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.medicalIdBtn,
                  Boolean(insurance?.card_image_url) && styles.medicalIdBtnHasImage,
                ]}
                onPress={handlePressMedicalCard}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.medicalIdBtnText,
                    Boolean(insurance?.card_image_url) && styles.medicalIdBtnTextHasImage,
                  ]}
                >
                  {insurance?.card_image_url ? <><AppIcon name="card-account-details-outline" />{" Thẻ BHYT"}</> : <><AppIcon name="card-account-details-outline" />{" Thẻ BHYT"}</>}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* 3 chỉ số cốt lõi trên 1 hàng */}
          <View style={styles.metricsRow}>
            <TouchableOpacity
              style={styles.metricBox}
              onPress={() => navigation.navigate('VitalsTab')}
              activeOpacity={0.75}
            >
              <Text style={styles.metricLabel}>Huyết áp</Text>
              <Text style={[styles.metricValue, { fontSize: scaleFont(15) }]}>{bpText}</Text>
              <Text style={styles.metricUnit}>mmHg</Text>
            </TouchableOpacity>

            <View style={styles.metricDivider} />

            <TouchableOpacity
              style={styles.metricBox}
              onPress={() => navigation.navigate('VitalsTab')}
              activeOpacity={0.75}
            >
              <Text style={styles.metricLabel}>{latestHeartRate ? 'Nhịp tim' : 'Đường huyết'}</Text>
              <Text style={[styles.metricValue, { fontSize: scaleFont(15) }]}>{hrOrGluText}</Text>
              <Text style={styles.metricUnit}>Gần nhất</Text>
            </TouchableOpacity>

            <View style={styles.metricDivider} />

            <TouchableOpacity
              style={styles.metricBox}
              onPress={() => navigation.navigate('RemindersTab', { stream: 'daily' })}
              activeOpacity={0.75}
            >
              <Text style={styles.metricLabel}>Lịch hôm nay</Text>
              <Text style={[styles.metricValue, { fontSize: scaleFont(15), color: '#0D9488' }]}>
                {todayReminders.length > 0 ? `${completedTodayCount}/${todayReminders.length}` : '0'}
              </Text>
              <Text style={styles.metricUnit}>Đã hoàn thành</Text>
            </TouchableOpacity>
          </View>

          {/* Chỉ hiện cảnh báo gọn khi chỉ số gần nhất có dấu hiệu bất thường */}
          {(latestVitalWarning === 'danger' || latestVitalWarning === 'warning') && (
            <TouchableOpacity
              style={[
                styles.alertBanner,
                latestVitalWarning === 'danger' ? styles.alertBannerDanger : styles.alertBannerWarning,
              ]}
              onPress={() => navigation.navigate('AITab')}
              activeOpacity={0.85}
            >
              <Text style={styles.alertIcon}>
                {latestVitalWarning === 'danger' ? <AppIcon name="alarm-light-outline" color="#DC2626" /> : <AppIcon name="alert-outline" color="#D97706" />}
              </Text>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.alertText,
                    latestVitalWarning === 'danger' ? { color: '#991B1B' } : { color: '#92400E' },
                  ]}
                  numberOfLines={2}
                >
                  {latestVitalWarning === 'danger'
                    ? 'Chỉ số sinh hiệu gần nhất vượt ngưỡng an toàn. Chạm để hỏi Bác sĩ AI ngay.'
                    : 'Chỉ số sinh hiệu gần nhất cần lưu ý theo dõi. Chạm để xem tư vấn từ Bác sĩ AI.'}
                </Text>
              </View>
              <Text style={styles.alertArrow}>›</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* 3. Lối tắt Thao tác nhanh */}
        <View style={styles.quickActionsHeader}>
          <Text style={[styles.sectionTitle, { fontSize: scaleFont(15) }]}>Chức năng nhanh</Text>
        </View>
        <View style={styles.quickActionsRow}>
          <TouchableOpacity
            style={styles.quickActionBtn}
            onPress={() => navigation.navigate('RecordsTab')}
            activeOpacity={0.8}
          >
            <View style={[styles.quickActionIcon, { backgroundColor: '#E0F2FE' }]}>
              <AppIcon name="folder-outline" style={styles.quickActionEmoji} standalone />
            </View>
            <Text style={[styles.quickActionLabel, { fontSize: scaleFont(11) }]} numberOfLines={1}>
              Bệnh án
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickActionBtn}
            onPress={() => navigation.navigate('RemindersTab')}
            activeOpacity={0.8}
          >
            <View style={[styles.quickActionIcon, { backgroundColor: '#FEF3C7' }]}>
              <AppIcon name="alarm" style={styles.quickActionEmoji} standalone />
            </View>
            <Text style={[styles.quickActionLabel, { fontSize: scaleFont(11) }]} numberOfLines={1}>
              Lịch nhắc
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickActionBtn}
            onPress={() => navigate('VaccineSchedule')}
            activeOpacity={0.8}
          >
            <View style={[styles.quickActionIcon, { backgroundColor: '#F3E8FF' }]}>
              <AppIcon name="needle" style={styles.quickActionEmoji} standalone />
            </View>
            <Text style={[styles.quickActionLabel, { fontSize: scaleFont(11) }]} numberOfLines={1}>
              Tiêm chủng
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickActionBtn}
            onPress={() => setShowSymptomModal(true)}
            activeOpacity={0.8}
          >
            <View style={[styles.quickActionIcon, { backgroundColor: '#FEE2E2' }]}>
              <AppIcon name="stethoscope" style={styles.quickActionEmoji} standalone />
            </View>
            <Text style={[styles.quickActionLabel, { fontSize: scaleFont(11) }]} numberOfLines={1}>
              Khám AI
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickActionBtn}
            onPress={() => setShowExpensesModal(true)}
            activeOpacity={0.8}
          >
            <View style={[styles.quickActionIcon, { backgroundColor: '#E0F2FE' }]}>
              <AppIcon name="credit-card-outline" style={styles.quickActionEmoji} standalone />
            </View>
            <Text style={[styles.quickActionLabel, { fontSize: scaleFont(11) }]} numberOfLines={1}>
              Chi phí
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickActionBtn}
            onPress={() => navigate('Reports')}
            activeOpacity={0.8}
          >
            <View style={[styles.quickActionIcon, { backgroundColor: '#EDE9FE' }]}>
              <AppIcon name="chart-bar" style={styles.quickActionEmoji} standalone />
            </View>
            <Text style={[styles.quickActionLabel, { fontSize: scaleFont(11) }]} numberOfLines={1}>
              Báo cáo
            </Text>
          </TouchableOpacity>
        </View>

        {/* 4. Lịch nhắc y tế trong ngày của thành viên (Dữ liệu thật) */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { fontSize: scaleFont(15) }]}>
            Lịch nhắc hôm nay ({todayReminders.length})
          </Text>
          <TouchableOpacity onPress={() => navigation.navigate('RemindersTab', { stream: 'daily' })}>
            <Text style={[styles.linkText, { fontSize: scaleFont(12) }]}>Quản lý lịch ›</Text>
          </TouchableOpacity>
        </View>

        {todayReminders.length === 0 ? (
          <TouchableOpacity
            style={styles.emptyReminderCard}
            onPress={() => navigation.navigate('RemindersTab', { stream: 'daily' })}
            activeOpacity={0.8}
          >
            <AppIcon name="alarm" style={styles.emptyReminderIcon} standalone />
            <View style={{ flex: 1 }}>
              <Text style={styles.emptyReminderTitle}>Chưa có lịch nhắc nào trong hôm nay</Text>
              <Text style={styles.emptyReminderSub}>Chạm để thêm lịch uống thuốc hoặc tái khám</Text>
            </View>
            <Text style={styles.linkText}>+ Thêm</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.todayReminderList}>
            {todayReminders.slice(0, 3).map((rem) => {
              const typeIcon =
                rem.reminder_type === 'medication'
                  ? '💊'
                  : rem.reminder_type === 'appointment' || rem.reminder_type === 'checkup'
                  ? '🏥'
                  : rem.reminder_type === 'vital_check'
                  ? '📊'
                  : '📌';
              return (
                <TouchableOpacity
                  key={rem.id}
                  style={styles.todayReminderItem}
                  onPress={() =>
                    rem.reminder_type === 'vaccination'
                      ? navigate('VaccineSchedule')
                      : navigation.navigate('RemindersTab', { stream: 'daily' })
                  }
                  activeOpacity={0.8}
                >
                  <AppIcon name={typeIcon} style={styles.todayReminderEmoji} standalone />
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={styles.todayReminderTitle} numberOfLines={1}>
                      {withIcons(rem.title)}
                    </Text>
                    <Text style={styles.todayReminderTime}>
                      <AppIcon name="clock-outline" /> {rem.formattedTimes} {rem.notes ? `• ${rem.notes}` : ''}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.todayReminderBadge,
                      rem.isCompletedToday
                        ? { backgroundColor: '#DCFCE7' }
                        : { backgroundColor: '#FEF3C7' },
                    ]}
                  >
                    <Text
                      style={[
                        styles.todayReminderBadgeText,
                        rem.isCompletedToday ? { color: '#15803D' } : { color: '#B45309' },
                      ]}
                    >
                      {rem.isCompletedToday ? <><AppIcon name="check" />{" Đã xong"}</> : 'Đến lịch'}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* 4b. AI chủ động: xu hướng sinh hiệu & tuân thủ uống thuốc của thành viên đang chọn */}
        {activeMember?.memberId && (
          <View style={{ marginHorizontal: 0 }}>
            <VitalsTrendInsightCard memberId={activeMember.memberId} refreshKey={vitals[0]?.id || vitals.length} compact />
            <AdherenceReportCard memberId={activeMember.memberId} compact />
          </View>
        )}

        {/* 5. Thông báo gọn nếu có mũi tiêm sắp đến hạn */}
        {upcomingVaccines.length > 0 && (
          <TouchableOpacity
            style={styles.vaccineCompactCard}
            onPress={() => navigate('VaccineSchedule')}
            activeOpacity={0.85}
          >
            <AppIcon name="needle" style={{ fontSize: 20 }} standalone />
            <View style={{ flex: 1 }}>
              <Text style={styles.vaccineCompactTitle}>
                Có {upcomingVaccines.length} mũi tiêm chủng sắp đến lịch
              </Text>
              <Text style={styles.vaccineCompactSub} numberOfLines={1}>
                Gần nhất: {upcomingVaccines[0].vaccine_name} ({upcomingVaccines[0].member_name})
              </Text>
            </View>
            <Text style={styles.linkText}>Xem sổ ›</Text>
          </TouchableOpacity>
        )}

        {/* 6. Sinh hiệu ghi nhận gần nhất (Tối đa 2 bản ghi để trang chủ gọn thoáng) */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { fontSize: scaleFont(15) }]}>Sinh hiệu gần nhất</Text>
          <TouchableOpacity onPress={() => navigation.navigate('VitalsTab')}>
            <Text style={[styles.linkText, { fontSize: scaleFont(12) }]}>Xem tất cả ›</Text>
          </TouchableOpacity>
        </View>

        {loading && !refreshing ? (
          <LoadingState message="Đang tải chỉ số sinh hiệu..." />
        ) : vitals.length === 0 ? (
          <EmptyState
            title="Chưa có dữ liệu sinh hiệu"
            description="Hãy ghi nhận Huyết áp, Đường huyết, Nhịp tim để theo dõi sức khỏe."
            actionTitle="+ Nhập chỉ số ngay"
            onAction={() => {
              setEditingVital(null);
              setShowAddVitalModal(true);
            }}
          />
        ) : (
          <View style={{ marginTop: 2 }}>
            {vitals.slice(0, 2).map((item) => (
              <VitalHistoryCard
                key={item.id}
                item={item}
                onPressCard={(vital) => {
                  setEditingVital(vital);
                  setShowAddVitalModal(true);
                }}
                onDelete={handleDeleteVital}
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

      <SymptomCheckerModal
        visible={showSymptomModal}
        onClose={() => setShowSymptomModal(false)}
        onOpenChatWithIntent={() => navigation.navigate('AITab')}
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

      <EmergencyMedicalIDModal
        visible={showMedicalIDModal}
        onClose={() => setShowMedicalIDModal(false)}
        memberName={activeMember?.displayName || user?.full_name || 'Trưởng nhóm'}
        relationship={activeMember?.relationship || activeMember?.role || 'Chủ tài khoản'}
        bloodType={user?.blood_type || 'O+'}
        allergies={user?.allergies || 'Không có tiền sử dị ứng thuốc nghiêm trọng'}
        underlyingConditions={user?.underlying_conditions || 'Theo dõi sức khỏe định kỳ'}
        emergencyContactName="Trung tâm Cấp cứu 115"
        emergencyContactPhone="115"
      />

      {/* MODAL XÁC NHẬN CẬP NHẬT ẢNH THẺ BHYT KHI CHƯA CÓ */}
      <Modal
        visible={showConfirmUpdateModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowConfirmUpdateModal(false)}
      >
        <TouchableOpacity
          style={styles.bhytPromptOverlay}
          activeOpacity={1}
          onPress={() => setShowConfirmUpdateModal(false)}
        >
          <TouchableWithoutFeedback>
            <View style={styles.bhytPromptCard}>
              <View style={styles.bhytPromptIconWrap}>
                <AppIcon name="card-account-details-outline" style={styles.bhytPromptIcon} standalone />
              </View>
              <Text style={styles.bhytPromptTitle}>Chưa có ảnh thẻ BHYT</Text>
              <Text style={styles.bhytPromptDesc}>
                Hồ sơ của <Text style={{ fontWeight: '700' }}>{activeMember?.displayName || user?.full_name || 'bạn'}</Text> chưa được cập nhật ảnh thẻ Bảo hiểm Y tế (BHYT).
                {'\n\n'}Bạn có muốn chuyển sang giao diện chụp ảnh thẻ BHYT để lưu lại ngay bây giờ không?
              </Text>

              <View style={styles.bhytPromptActionRow}>
                <TouchableOpacity
                  style={styles.btnBhytCancel}
                  onPress={() => setShowConfirmUpdateModal(false)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.btnBhytCancelText}>Để sau</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.btnBhytConfirm}
                  onPress={() => {
                    setShowConfirmUpdateModal(false);
                    setAutoOpenInsuranceCamera(true);
                    setShowAddInsuranceModal(true);
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={styles.btnBhytConfirmText}><AppIcon name="camera-outline" /> Chụp ảnh thẻ</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      {/* MODAL XEM ẢNH THẺ BHYT ĐÃ LƯU */}
      <Modal
        visible={showInsuranceImageModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowInsuranceImageModal(false)}
      >
        <TouchableOpacity
          style={styles.bhytImageOverlay}
          activeOpacity={1}
          onPress={() => setShowInsuranceImageModal(false)}
        >
          <TouchableWithoutFeedback>
            <View style={styles.bhytImageCard}>
              <View style={styles.bhytImageHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.bhytImageTitle}>Ảnh thẻ Bảo hiểm Y tế (BHYT)</Text>
                  <Text style={styles.bhytImageSub}>
                    {activeMember?.displayName || user?.full_name || 'Thành viên'}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setShowInsuranceImageModal(false)}
                  style={styles.bhytCloseBtn}
                >
                  <AppIcon name="close" style={styles.bhytCloseText} standalone />
                </TouchableOpacity>
              </View>

              {insurance?.card_image_url ? (
                <View style={styles.bhytPhotoWrap}>
                  <Image
                    source={{ uri: insurance.card_image_url }}
                    style={styles.bhytFullImage}
                    resizeMode="contain"
                  />
                </View>
              ) : null}

              {/* Thông tin thẻ */}
              <View style={styles.bhytMetaBox}>
                <Text style={styles.bhytMetaLine}>
                  Mã thẻ BHYT: <Text style={styles.bhytMetaBold}>{insurance?.card_number || 'Chưa cập nhật'}</Text>
                </Text>
                {Boolean(insurance?.registered_hospital) && (
                  <Text style={styles.bhytMetaLine}>
                    Nơi KCB: <Text style={styles.bhytMetaBold}>{insurance?.registered_hospital}</Text>
                  </Text>
                )}
                {Boolean(insurance?.expiry_date) && (
                  <Text style={styles.bhytMetaLine}>
                    Hạn sử dụng: <Text style={styles.bhytMetaBold}>{formatDateVN(insurance?.expiry_date)}</Text>
                  </Text>
                )}
              </View>

              <View style={styles.bhytImageFooter}>
                <TouchableOpacity
                  style={styles.btnRetakeBhyt}
                  onPress={() => {
                    setShowInsuranceImageModal(false);
                    setAutoOpenInsuranceCamera(true);
                    setShowAddInsuranceModal(true);
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={styles.btnRetakeBhytText}><AppIcon name="camera-outline" /> Chụp lại / Cập nhật</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.btnCloseBhyt}
                  onPress={() => setShowInsuranceImageModal(false)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.btnCloseBhytText}>Đóng</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      {/* MODAL THÊM / CHỤP ẢNH THẺ BHYT */}
      <AddInsuranceModal
        visible={showAddInsuranceModal}
        onClose={() => {
          setShowAddInsuranceModal(false);
          setAutoOpenInsuranceCamera(false);
        }}
        onSuccess={async () => {
          setShowAddInsuranceModal(false);
          setAutoOpenInsuranceCamera(false);
          showSuccess('Đã cập nhật ảnh thẻ BHYT thành công!');
          await fetchInsurance();
        }}
        memberId={targetInsuranceMemberId}
        memberName={activeMember?.displayName || user?.full_name}
        initialInsurance={insurance}
        autoOpenCamera={autoOpenInsuranceCamera}
      />

      {/* Nút SOS Khẩn cấp (Hỗ trợ nhấn giữ 2-3s kích hoạt tức thì hoặc chạm nhanh để mở modal) */}
      <TouchableOpacity
        activeOpacity={0.85}
        onPressIn={handleSOSPressIn}
        onPressOut={handleSOSPressOut}
        style={styles.floatingSosBtn}
      >
        <AppIcon color="#FFFFFF" name="alarm-light-outline" style={styles.floatingSosIcon} />
        <Text style={styles.floatingSosText}>SOS</Text>
      </TouchableOpacity>

      {/* Hiệu ứng hiển thị đếm ngược & tiến trình khi nhấn giữ nút SOS */}
      <SOSHoldingOverlay
        visible={holdingSOS}
        progress={sosProgress}
        countdownSeconds={sosCountdown}
        isTriggered={sosTriggered}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    paddingHorizontal: 0,
    paddingTop: spacing.sm,
    paddingBottom: 90,
  },
  overviewCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.soft,
  },
  overviewTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    gap: 8,
  },
  overviewMemberAvatarCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  overviewMemberAvatarImg: {
    width: 42,
    height: 42,
    borderRadius: 21,
  },
  overviewMemberAvatarLetter: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  memberLabel: {
    color: colors.textSecondary,
    fontWeight: '500',
    marginBottom: 2,
  },
  memberName: {
    color: colors.textPrimary,
    fontWeight: '800',
  },
  overviewBadges: {
    alignItems: 'flex-end',
    gap: 6,
  },
  scoreBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  scoreValue: {
    fontSize: 12,
    fontWeight: '800',
  },
  medicalIdBtn: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  medicalIdBtnHasImage: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  medicalIdBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  medicalIdBtnTextHasImage: {
    color: '#065F46',
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  metricBox: {
    flex: 1,
    alignItems: 'center',
  },
  metricDivider: {
    width: 1,
    height: 32,
    backgroundColor: '#E2E8F0',
  },
  metricLabel: {
    fontSize: 11,
    color: '#64748B',
    marginBottom: 2,
    fontWeight: '600',
  },
  metricValue: {
    fontWeight: '800',
    color: '#0F172A',
  },
  metricUnit: {
    fontSize: 10,
    color: '#94A3B8',
    marginTop: 1,
  },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    gap: 8,
  },
  alertBannerDanger: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  alertBannerWarning: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  alertIcon: {
    fontSize: 18,
  },
  alertText: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  alertArrow: {
    fontSize: 20,
    fontWeight: '700',
    color: '#64748B',
  },
  quickActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    marginBottom: spacing.md,
    gap: 8,
  },
  quickActionsHeader: {
    marginBottom: spacing.xs,
  },
  quickActionBtn: {
    width: '31%',
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 4,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.soft,
  },
  quickActionIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  quickActionEmoji: {
    fontSize: 18,
  },
  quickActionLabel: {
    color: colors.textPrimary,
    fontWeight: '600',
    textAlign: 'center',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  linkText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '700',
  },
  emptyReminderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 12,
  },
  emptyReminderIcon: {
    fontSize: 24,
  },
  emptyReminderTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  emptyReminderSub: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  todayReminderList: {
    marginBottom: spacing.md,
    gap: 8,
  },
  todayReminderItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
  },
  todayReminderEmoji: {
    fontSize: 20,
  },
  todayReminderTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  todayReminderTime: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  todayReminderBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  todayReminderBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  vaccineCompactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDFA',
    borderRadius: 12,
    padding: 12,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: '#99F6E4',
    gap: 10,
  },
  vaccineCompactTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F766E',
  },
  vaccineCompactSub: {
    fontSize: 11,
    color: '#115E59',
    marginTop: 1,
  },
  floatingSosBtn: {
    position: 'absolute',
    bottom: 24,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#DC2626',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#DC2626',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 8,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    zIndex: 999,
  },
  floatingSosIcon: {
    fontSize: 16,
  },
  floatingSosText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 10,
    letterSpacing: 0.8,
    marginTop: -2,
  },
  // BHYT Prompt Modal Styles
  bhytPromptOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  bhytPromptCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 6,
  },
  bhytPromptIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  bhytPromptIcon: {
    fontSize: 26,
  },
  bhytPromptTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 8,
    textAlign: 'center',
  },
  bhytPromptDesc: {
    fontSize: 13,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 20,
  },
  bhytPromptActionRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  btnBhytCancel: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnBhytCancelText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  btnBhytConfirm: {
    flex: 1.5,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#0D9488',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0D9488',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  btnBhytConfirmText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  // BHYT Image Viewer Modal Styles
  bhytImageOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  bhytImageCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    maxHeight: '90%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
  },
  bhytImageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  bhytImageTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  bhytImageSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  bhytCloseBtn: {
    padding: 4,
  },
  bhytCloseText: {
    fontSize: 18,
    color: '#94A3B8',
    fontWeight: '700',
  },
  bhytPhotoWrap: {
    width: '100%',
    height: 220,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bhytFullImage: {
    width: '100%',
    height: '100%',
  },
  bhytMetaBox: {
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#CCFBF1',
    borderRadius: 10,
    padding: 10,
    marginBottom: 14,
    gap: 4,
  },
  bhytMetaLine: {
    fontSize: 12,
    color: '#115E59',
  },
  bhytMetaBold: {
    fontWeight: '700',
    color: '#0F766E',
  },
  bhytImageFooter: {
    flexDirection: 'row',
    gap: 10,
  },
  btnRetakeBhyt: {
    flex: 1.4,
    backgroundColor: '#0D9488',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnRetakeBhytText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  btnCloseBhyt: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnCloseBhytText: {
    color: '#64748B',
    fontSize: 12.5,
    fontWeight: '600',
  },
});
