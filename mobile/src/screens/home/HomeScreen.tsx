import React, { useState, useEffect, useCallback } from 'react';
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
import { Header } from '../../components/common/Header';
import { HealthCard } from '../../components/common/HealthCard';
import { Button } from '../../components/common/Button';
import { LoadingState, EmptyState } from '../../components/common/LoadingState';
import { MemberSelectorBar } from '../../components/common/MemberSelectorBar';
import { AIAssistantBubble } from '../../components/common/AIAssistantBubble';
import { FamilyModal } from '../family/FamilyModal';
import { AddVitalModal } from '../vitals/AddVitalModal';
import { AddExpenseModal } from '../expenses/AddExpenseModal';
import { useFamily } from '../../context/FamilyContext';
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
import { DoctorReportModal } from '../../components/common/DoctorReportModal';

type Props = BottomTabScreenProps<MainTabParamList, 'HomeTab'>;

export const HomeScreen: React.FC<Props> = ({ navigation }) => {
  const { activeMember, refreshFamilies } = useFamily();
  const { showWarning, showSuccess, showError } = useToast();
  const { isSeniorMode, toggleSeniorMode, scaleFont } = useSeniorMode();
  const [vitals, setVitals] = useState<VitalSign[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showFamilyModal, setShowFamilyModal] = useState(false);
  const [showAddVitalModal, setShowAddVitalModal] = useState(false);
  const [showAddExpenseModal, setShowAddExpenseModal] = useState(false);
  const [editingVital, setEditingVital] = useState<VitalSign | null>(null);
  const [showActionsModal, setShowActionsModal] = useState(false);
  const [selectedVitalForActions, setSelectedVitalForActions] = useState<VitalSign | null>(null);

  // Big Update Modals
  const [showSymptomModal, setShowSymptomModal] = useState(false);
  const [showSOSModal, setShowSOSModal] = useState(false);
  const [showDoctorReportModal, setShowDoctorReportModal] = useState(false);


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

  useEffect(() => {
    fetchLatestVitals();
  }, [fetchLatestVitals]);

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshFamilies();
    await fetchLatestVitals();
    setRefreshing(false);
  };

  const latestVital = vitals.length > 0 ? vitals[0] : null;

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

    Alert.alert(
      'Xác nhận xóa',
      'Bạn có chắc chắn muốn xóa bản ghi sinh hiệu này không?',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: async () => {
            try {
              await vitalsService.deleteVitalSign(target.id);
              showSuccess('Đã xóa bản ghi sinh hiệu thành công!');
              fetchLatestVitals();
            } catch (e: any) {
              showError(e?.response?.data?.message || 'Không thể xóa bản ghi sinh hiệu.');
            }
          },
        },
      ]
    );
  };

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
        {/* Chế độ Người cao tuổi (Senior Mode Toggle) */}
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={toggleSeniorMode}
          style={[styles.seniorModeToggleBar, isSeniorMode && styles.seniorModeToggleBarActive]}
        >
          <Text style={styles.seniorModeIcon}>👴</Text>
          <Text style={[styles.seniorModeText, { fontSize: scaleFont(12) }]}>
            {isSeniorMode ? 'Chế độ Người cao tuổi: Đang BẬT (Cỡ chữ to)' : 'Bật Chế độ Người cao tuổi (Senior Mode)'}
          </Text>
          <View style={[styles.seniorModeSwitch, isSeniorMode && styles.seniorModeSwitchActive]}>
            <Text style={styles.switchDotText}>{isSeniorMode ? 'BẬT' : 'TẮT'}</Text>
          </View>
        </TouchableOpacity>

        {/* Thanh chọn nhanh thành viên gia đình */}
        <MemberSelectorBar style={{ marginBottom: spacing.sm }} />

        {/* ĐIỂM SỨC KHỎE GIA ĐÌNH (APPLE HEALTH INDEX WIDGET) */}
        <FamilyHealthScoreCard
          familyId={activeMember?.familyId}
          onPressDetails={() => setShowDoctorReportModal(true)}
        />

        {/* Trợ lý AI Cảnh báo Sức khỏe Chủ động */}
        <AIAssistantBubble
          memberName={activeMember?.displayName || 'Thành viên'}
          latestVital={latestVital}
          onNavigateToChat={() => navigation.navigate('AITab')}
          onRecordVital={() => {
            setEditingVital(null);
            setShowAddVitalModal(true);
          }}
        />

        {/* Banner Khẩn cấp SOS (Life360) */}
        <View style={styles.sosCard}>
          <View style={styles.sosHeader}>
            <Text style={styles.sosIcon}>🚨</Text>
            <View style={styles.sosTextCol}>
              <Text style={styles.sosTitle}>Cứu Hộ Khẩn Cấp (SOS)</Text>
              <Text style={styles.sosDesc}>Phát cảnh báo GPS & Thẻ Y Tế Cấp Cứu cho gia đình</Text>
            </View>
          </View>
          <TouchableOpacity
            style={styles.sosButton}
            onPress={() => setShowSOSModal(true)}
          >
            <Text style={styles.sosButtonText}>KÍCH HOẠT SOS</Text>
          </TouchableOpacity>
        </View>

        {/* Lối tắt hành động nhanh */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Hành động nhanh</Text>
        </View>
        <View style={styles.actionGrid}>
          {/* Sàng lọc triệu chứng Ada Health */}
          <TouchableOpacity style={styles.actionItem} onPress={() => setShowSymptomModal(true)}>
            <View style={[styles.actionIconCircle, { backgroundColor: '#FEE2E2' }]}>
              <Text style={styles.actionSymbol}>🩺</Text>
            </View>
            <Text style={styles.actionLabel}>Khám bệnh AI</Text>
          </TouchableOpacity>

          {/* Xuất hồ sơ lâm sàng Bác sĩ */}
          <TouchableOpacity style={styles.actionItem} onPress={() => setShowDoctorReportModal(true)}>
            <View style={[styles.actionIconCircle, { backgroundColor: '#DBEAFE' }]}>
              <Text style={styles.actionSymbol}>📄</Text>
            </View>
            <Text style={styles.actionLabel}>Hồ sơ Bác sĩ</Text>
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
            <Text style={styles.actionLabel}>Đo sinh hiệu</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionItem} onPress={() => navigation.navigate('RecordsTab')}>
            <View style={[styles.actionIconCircle, { backgroundColor: colors.secondaryLight }]}>
              <Text style={styles.actionSymbol}>📋</Text>
            </View>
            <Text style={styles.actionLabel}>Xem bệnh án</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionItem} onPress={() => navigation.navigate('RemindersTab')}>
            <View style={[styles.actionIconCircle, { backgroundColor: '#FEF3C7' }]}>
              <Text style={styles.actionSymbol}>⏰</Text>
            </View>
            <Text style={styles.actionLabel}>Lịch nhắc</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionItem} onPress={() => navigation.navigate('AITab')}>
            <View style={[styles.actionIconCircle, { backgroundColor: '#E0F2FE' }]}>
              <Text style={styles.actionSymbol}>🤖</Text>
            </View>
            <Text style={styles.actionLabel}>Trợ lý AI</Text>
          </TouchableOpacity>
        </View>


        {/* Tóm tắt Sinh hiệu Mới nhất */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Sinh hiệu ghi nhận gần nhất</Text>
          <TouchableOpacity onPress={() => navigation.navigate('VitalsTab')}>
            <Text style={styles.linkText}>Xem tất cả ›</Text>
          </TouchableOpacity>
        </View>

        {loading && !refreshing ? (
          <LoadingState message="Đang tải chỉ số sinh hiệu..." />
        ) : !latestVital ? (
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
          <View style={styles.vitalsSummaryGrid}>
            {latestVital.systolic_bp || latestVital.systolicBp ? (
              <HealthCard
                title="Huyết áp"
                value={`${latestVital.systolic_bp || latestVital.systolicBp}/${latestVital.diastolic_bp || latestVital.diastolicBp}`}
                unit="mmHg"
                measuredAt={latestVital.measured_at || latestVital.measuredAt}
                warningLevel={latestVital.warning_level || latestVital.warningLevel || 'normal'}
                icon={<Text>🫀</Text>}
                onPress={() => navigation.navigate('VitalsTab')}
                onMenuPress={() => handleOpenVitalMenu(latestVital)}
              />
            ) : null}

            {latestVital.blood_glucose !== undefined || latestVital.bloodGlucose !== undefined ? (
              <HealthCard
                title="Đường huyết"
                value={latestVital.blood_glucose ?? latestVital.bloodGlucose ?? 0}
                unit="mg/dL"
                subtitle={`Trạng thái: ${latestVital.glucose_state || latestVital.glucoseState || 'Mẫu'}`}
                measuredAt={latestVital.measured_at || latestVital.measuredAt}
                warningLevel={latestVital.warning_level || latestVital.warningLevel || 'normal'}
                icon={<Text>🩸</Text>}
                onPress={() => navigation.navigate('VitalsTab')}
                onMenuPress={() => handleOpenVitalMenu(latestVital)}
              />
            ) : null}

            {latestVital.heart_rate !== undefined || latestVital.heartRate !== undefined ? (
              <HealthCard
                title="Nhịp tim"
                value={latestVital.heart_rate ?? latestVital.heartRate ?? 0}
                unit="nhịp/phút"
                measuredAt={latestVital.measured_at || latestVital.measuredAt}
                warningLevel={latestVital.warning_level || latestVital.warningLevel || 'normal'}
                icon={<Text>💓</Text>}
                onPress={() => navigation.navigate('VitalsTab')}
                onMenuPress={() => handleOpenVitalMenu(latestVital)}
              />
            ) : null}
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

      {/* Modal Tùy chọn 3 Chấm (Chỉnh sửa / Xóa sinh hiệu) */}
      <Modal visible={showActionsModal} transparent animationType="fade" onRequestClose={() => setShowActionsModal(false)}>
        <TouchableOpacity
          style={styles.actionsOverlay}
          activeOpacity={1}
          onPress={() => setShowActionsModal(false)}
        >
          <View style={styles.actionsSheetCard}>
            <Text style={styles.actionsSheetTitle}>Tùy chọn sinh hiệu</Text>

            <TouchableOpacity style={styles.actionRowBtn} onPress={handleEditVital}>
              <Text style={styles.actionRowIcon}>✏️</Text>
              <Text style={styles.actionRowText}>Chỉnh sửa chỉ số</Text>
            </TouchableOpacity>

            <TouchableOpacity style={[styles.actionRowBtn, styles.actionDeleteRowBtn]} onPress={handleDeleteVital}>
              <Text style={styles.actionRowIcon}>🗑️</Text>
              <Text style={styles.actionDeleteRowText}>Xóa bản ghi này</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.closeActionsBtn} onPress={() => setShowActionsModal(false)}>
              <Text style={styles.closeActionsText}>Hủy</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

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
  sosCard: {
    backgroundColor: colors.statusDangerBg,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.statusDanger + '40',
    ...shadows.soft,
  },
  sosHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  sosIcon: {
    fontSize: 28,
    marginRight: spacing.sm,
  },
  sosTextCol: {
    flex: 1,
  },
  sosTitle: {
    ...typography.h3,
    color: colors.statusDanger,
  },
  sosDesc: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  sosButton: {
    backgroundColor: colors.statusDanger,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.xs + 4,
    alignItems: 'center',
  },
  sosButtonText: {
    ...typography.bodyBold,
    color: colors.textInverted,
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
  actionsOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.md,
  },
  actionsSheetCard: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    ...shadows.medium,
  },
  actionsSheetTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginBottom: spacing.md,
    textAlign: 'center',
  },
  actionRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.xs,
    backgroundColor: colors.surfaceSecondary,
  },
  actionDeleteRowBtn: {
    backgroundColor: colors.statusDangerBg,
  },
  actionRowIcon: {
    fontSize: 18,
    marginRight: spacing.xs + 2,
  },
  actionRowText: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  actionDeleteRowText: {
    ...typography.bodyBold,
    color: colors.statusDanger,
  },
  closeActionsBtn: {
    marginTop: spacing.md,
    paddingVertical: spacing.xs + 4,
    alignItems: 'center',
    backgroundColor: colors.surfaceSecondary,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  closeActionsText: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  seniorModeToggleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  seniorModeToggleBarActive: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
  },
  seniorModeIcon: {
    fontSize: 18,
    marginRight: 8,
  },
  seniorModeText: {
    flex: 1,
    fontWeight: '700',
    color: '#334155',
  },
  seniorModeSwitch: {
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  seniorModeSwitchActive: {
    backgroundColor: '#D97706',
  },
  switchDotText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#475569',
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
});

