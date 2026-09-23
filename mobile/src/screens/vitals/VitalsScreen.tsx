import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  TouchableOpacity,
  Modal,
  ScrollView,
  Alert,
} from 'react-native';
import { Header } from '../../components/common/Header';
import { WarningBadge } from '../../components/common/WarningBadge';
import { TrendChart, ChartDataPoint, TimeRange } from '../../components/common/TrendChart';
import { LoadingState, EmptyState } from '../../components/common/LoadingState';
import { MemberSelectorBar } from '../../components/common/MemberSelectorBar';
import { AIAssistantBubble } from '../../components/common/AIAssistantBubble';
import { AIVitalsModal } from '../../components/common/AIVitalsModal';
import { AddVitalModal } from './AddVitalModal';
import { FamilyModal } from '../family/FamilyModal';
import { useFamily } from '../../context/FamilyContext';
import { useSeniorMode } from '../../context/SeniorModeContext';
import { vitalsService } from '../../api/vitals.service';
import { VitalSign } from '../../types';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';

export type VitalTypeKey =
  | 'blood_pressure'
  | 'blood_glucose'
  | 'weight'
  | 'height'
  | 'temperature'
  | 'heart_rate';

export type HistoryFilterMode = 'all' | 'today' | 'yesterday' | '7d' | 'custom';

const VITAL_TYPE_OPTIONS: { key: VitalTypeKey; label: string; unit: string; icon: string }[] = [
  { key: 'blood_pressure', label: 'Huyết áp', unit: 'mmHg', icon: '🩺' },
  { key: 'blood_glucose', label: 'Đường huyết', unit: 'mg/dL', icon: '🩸' },
  { key: 'weight', label: 'Cân nặng', unit: 'kg', icon: '⚖️' },
  { key: 'height', label: 'Chiều cao', unit: 'cm', icon: '📏' },
  { key: 'temperature', label: 'Nhiệt độ', unit: '°C', icon: '🌡️' },
  { key: 'heart_rate', label: 'Nhịp tim', unit: 'bpm', icon: '💓' },
];

export const VitalsScreen: React.FC = () => {
  const { activeMember } = useFamily();
  const { scaleFont } = useSeniorMode();
  const [vitals, setVitals] = useState<VitalSign[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingVital, setEditingVital] = useState<VitalSign | null>(null);
  const [showActionsModal, setShowActionsModal] = useState(false);
  const [selectedVitalForActions, setSelectedVitalForActions] = useState<VitalSign | null>(null);
  const [showFamilyModal, setShowFamilyModal] = useState(false);
  const [timeframe, setTimeframe] = useState<TimeRange>('7d');
  const [selectedVitalType, setSelectedVitalType] = useState<VitalTypeKey>('blood_pressure');
  const [showVitalTypeModal, setShowVitalTypeModal] = useState(false);
  const [showAIVitalsModal, setShowAIVitalsModal] = useState(false);

  // Chức năng lọc lịch sử theo ngày (Chọn trực tiếp qua lịch)
  const [historyFilterMode, setHistoryFilterMode] = useState<HistoryFilterMode>('all');
  const [selectedFilterDateObj, setSelectedFilterDateObj] = useState<Date | null>(null);
  const [showHistoryDateModal, setShowHistoryDateModal] = useState(false);

  // Lịch chọn trực tiếp state
  const [calFilterMonth, setCalFilterMonth] = useState(new Date().getMonth() + 1);
  const [calFilterYear, setCalFilterYear] = useState(new Date().getFullYear());

  const fetchVitals = useCallback(async () => {
    if (!activeMember?.memberId) return;
    setLoading(true);
    try {
      const data = await vitalsService.getMemberVitalSigns(activeMember.memberId);
      setVitals(data);
    } catch (e) {
      console.warn('Lỗi lấy danh sách sinh hiệu:', e);
    } finally {
      setLoading(false);
    }
  }, [activeMember]);

  useEffect(() => {
    fetchVitals();
  }, [fetchVitals]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchVitals();
    setRefreshing(false);
  };

  const handleOpenVitalMenu = (vital: VitalSign) => {
    setSelectedVitalForActions(vital);
    setShowActionsModal(true);
  };

  const handleEditVital = () => {
    if (!selectedVitalForActions) return;
    setEditingVital(selectedVitalForActions);
    setShowActionsModal(false);
    setShowAddModal(true);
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
              Alert.alert('Thành công', 'Đã xóa bản ghi sinh hiệu thành công!');
              fetchVitals();
            } catch (e: any) {
              Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể xóa bản ghi sinh hiệu.');
            }
          },
        },
      ]
    );
  };

  const currentVitalOption =
    VITAL_TYPE_OPTIONS.find((v) => v.key === selectedVitalType) || VITAL_TYPE_OPTIONS[0];

  // Convert vitals data into TrendChart format dynamically based on selectedVitalType & timeframe
  const getChartPoints = (): ChartDataPoint[] => {
    if (!vitals || vitals.length === 0) return [];

    const now = new Date().getTime();

    const filtered = vitals.filter((v) => {
      // 1. Filter by vital type
      let hasValue = false;
      if (selectedVitalType === 'blood_pressure') hasValue = Boolean(v.systolic_bp || v.systolicBp);
      else if (selectedVitalType === 'blood_glucose') hasValue = Boolean(v.blood_glucose || v.bloodGlucose);
      else if (selectedVitalType === 'weight') hasValue = Boolean(v.weight);
      else if (selectedVitalType === 'height') hasValue = Boolean(v.height);
      else if (selectedVitalType === 'temperature') hasValue = Boolean(v.temperature);
      else if (selectedVitalType === 'heart_rate') hasValue = Boolean(v.heart_rate || v.heartRate);

      if (!hasValue) return false;

      // 2. Filter by timeframe range (7d, 1m, 1y, 3y, all)
      if (timeframe === 'all') return true;

      const dateStr = v.measured_at || v.measuredAt || '';
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return true;

      const diffDays = (now - d.getTime()) / (1000 * 60 * 60 * 24);
      if (timeframe === '7d') return diffDays <= 7;
      if (timeframe === '1m') return diffDays <= 30;
      if (timeframe === '1y') return diffDays <= 365;
      if (timeframe === '3y') return diffDays <= 1095;

      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      const da = new Date(a.measured_at || a.measuredAt || 0).getTime();
      const db = new Date(b.measured_at || b.measuredAt || 0).getTime();
      return da - db;
    });

    return sorted.map((v) => {
      const dateStr = v.measured_at || v.measuredAt || '';
      const d = new Date(dateStr);
      const label = isNaN(d.getTime()) ? '' : `${d.getDate()}/${d.getMonth() + 1}`;

      let val = 0;
      let secVal: number | undefined = undefined;

      if (selectedVitalType === 'blood_pressure') {
        val = Number(v.systolic_bp || v.systolicBp || 0);
        secVal = Number(v.diastolic_bp || v.diastolicBp || 0);
      } else if (selectedVitalType === 'blood_glucose') {
        val = Number(v.blood_glucose || v.bloodGlucose || 0);
      } else if (selectedVitalType === 'weight') {
        val = Number(v.weight || 0);
      } else if (selectedVitalType === 'height') {
        val = Number(v.height || 0);
      } else if (selectedVitalType === 'temperature') {
        val = Number(v.temperature || 0);
      } else if (selectedVitalType === 'heart_rate') {
        val = Number(v.heart_rate || v.heartRate || 0);
      }

      return {
        label,
        value: val,
        secondaryValue: secVal,
        warningLevel: v.warning_level || v.warningLevel || 'normal',
      };
    });
  };

  // Label hiển thị trên nút lọc theo ngày
  const getHistoryFilterLabel = (): string => {
    if (historyFilterMode === 'all') return 'Tất cả ngày';
    if (historyFilterMode === 'today') return 'Hôm nay';
    if (historyFilterMode === 'yesterday') return 'Hôm qua';
    if (historyFilterMode === '7d') return '7 ngày qua';
    if (historyFilterMode === 'custom' && selectedFilterDateObj) {
      const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
      return `${pad(selectedFilterDateObj.getDate())}/${pad(selectedFilterDateObj.getMonth() + 1)}/${selectedFilterDateObj.getFullYear()}`;
    }
    return 'Lọc ngày';
  };

  // Filter danh sách lịch sử đo ghi nhận theo ngày đã chọn
  const getFilteredVitalsHistory = (): VitalSign[] => {
    if (historyFilterMode === 'all') return vitals;

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    return vitals.filter((v) => {
      const measuredDate = new Date(v.measured_at || v.measuredAt || 0);
      if (isNaN(measuredDate.getTime())) return false;
      const itemDayStart = new Date(
        measuredDate.getFullYear(),
        measuredDate.getMonth(),
        measuredDate.getDate()
      ).getTime();

      if (historyFilterMode === 'today') {
        return itemDayStart === todayStart;
      }
      if (historyFilterMode === 'yesterday') {
        const yesterdayStart = todayStart - 86400000;
        return itemDayStart === yesterdayStart;
      }
      if (historyFilterMode === '7d') {
        const diffDays = (todayStart - itemDayStart) / 86400000;
        return diffDays >= 0 && diffDays <= 7;
      }
      if (historyFilterMode === 'custom' && selectedFilterDateObj) {
        const customTargetStart = new Date(
          selectedFilterDateObj.getFullYear(),
          selectedFilterDateObj.getMonth(),
          selectedFilterDateObj.getDate()
        ).getTime();
        return itemDayStart === customTargetStart;
      }
      return true;
    });
  };

  // Trực quan hóa Lịch chọn ngày trực tiếp (Visual Calendar Matrix)
  const renderFilterCalendarMatrix = () => {
    const firstDay = new Date(calFilterYear, calFilterMonth - 1, 1).getDay(); // 0 = Sun
    const totalDays = new Date(calFilterYear, calFilterMonth, 0).getDate();

    const cells: (number | null)[] = [];
    for (let i = 0; i < firstDay; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= totalDays; d++) {
      cells.push(d);
    }

    const handlePrevMonth = () => {
      if (calFilterMonth === 1) {
        setCalFilterMonth(12);
        setCalFilterYear(calFilterYear - 1);
      } else {
        setCalFilterMonth(calFilterMonth - 1);
      }
    };

    const handleNextMonth = () => {
      if (calFilterMonth === 12) {
        setCalFilterMonth(1);
        setCalFilterYear(calFilterYear + 1);
      } else {
        setCalFilterMonth(calFilterMonth + 1);
      }
    };

    const handleSelectDay = (dayNum: number) => {
      const selected = new Date(calFilterYear, calFilterMonth - 1, dayNum);
      setSelectedFilterDateObj(selected);
      setHistoryFilterMode('custom');
      setShowHistoryDateModal(false);
    };

    return (
      <View style={styles.calendarContainer}>
        <View style={styles.calHeaderNav}>
          <TouchableOpacity onPress={handlePrevMonth} style={styles.calNavArrow}>
            <Text style={styles.calNavArrowText}>‹</Text>
          </TouchableOpacity>
          <Text style={styles.calHeaderTitle}>
            Tháng {calFilterMonth}, {calFilterYear}
          </Text>
          <TouchableOpacity onPress={handleNextMonth} style={styles.calNavArrow}>
            <Text style={styles.calNavArrowText}>›</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.calWeekDaysRow}>
          {['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'].map((w, idx) => (
            <Text key={idx} style={styles.calWeekDayText}>
              {w}
            </Text>
          ))}
        </View>

        <View style={styles.calGrid}>
          {cells.map((dayNum, idx) => {
            if (dayNum === null) {
              return <View key={idx} style={styles.calCellEmpty} />;
            }

            const isSelected =
              historyFilterMode === 'custom' &&
              selectedFilterDateObj &&
              selectedFilterDateObj.getDate() === dayNum &&
              selectedFilterDateObj.getMonth() + 1 === calFilterMonth &&
              selectedFilterDateObj.getFullYear() === calFilterYear;

            return (
              <TouchableOpacity
                key={idx}
                style={[styles.calCell, isSelected && styles.calCellSelected]}
                onPress={() => handleSelectDay(dayNum)}
              >
                <Text style={[styles.calCellText, isSelected && styles.calCellTextSelected]}>
                  {dayNum}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    );
  };

  const renderVitalItem = ({ item }: { item: VitalSign }) => {
    const measuredDate = item.measured_at || item.measuredAt || '';
    const warningLevel = item.warning_level || item.warningLevel || 'normal';

    return (
      <View style={styles.historyCard}>
        <View style={styles.cardTop}>
          <Text style={styles.dateText}>📅 {new Date(measuredDate).toLocaleString('vi-VN')}</Text>
          <View style={styles.cardTopRight}>
            <WarningBadge level={warningLevel} size="sm" />
            <TouchableOpacity
              style={styles.threeDotsBtn}
              onPress={() => handleOpenVitalMenu(item)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={styles.threeDotsIcon}>⋮</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.metricsGrid}>
          {item.systolic_bp || item.systolicBp ? (
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>Huyết áp</Text>
              <Text style={styles.metricValue}>
                {item.systolic_bp || item.systolicBp}/{item.diastolic_bp || item.diastolicBp} <Text style={styles.unit}>mmHg</Text>
              </Text>
            </View>
          ) : null}

          {item.blood_glucose || item.bloodGlucose ? (
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>Đường huyết: {item.glucose_state || item.glucoseState || 'fasting'} </Text>
              <Text style={styles.metricValue}>
                {item.blood_glucose || item.bloodGlucose} <Text style={styles.unit}>mg/dL</Text>
              </Text>
            </View>
          ) : null}

          {item.heart_rate || item.heartRate ? (
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>Nhịp tim</Text>
              <Text style={styles.metricValue}>
                {item.heart_rate || item.heartRate} <Text style={styles.unit}>bpm</Text>
              </Text>
            </View>
          ) : null}

          {item.weight ? (
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>Cân nặng: {item.weight} kg</Text>
            </View>
          ) : null}

          {item.height ? (
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>Chiều cao: {item.height} cm</Text>
            </View>
          ) : null}

          {item.temperature ? (
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>Nhiệt độ: {item.temperature} °C</Text>
            </View>
          ) : null}

          {item.bmi ? (
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>BMI (Thể trạng): {item.bmi} kg/m²</Text>
            </View>
          ) : null}
        </View>

        {item.notes ? <Text style={styles.notesText}>📝 {item.notes}</Text> : null}
      </View>
    );
  };

  const chartData = getChartPoints();
  const historyVitals = getFilteredVitalsHistory();

  return (
    <View style={styles.container}>
      <Header
        title="Nhật ký Sinh hiệu"
        subtitle="Theo dõi & Biểu đồ xu hướng chỉ số"
        showMemberSelector
        onMemberSelectorPress={() => setShowFamilyModal(true)}
        rightAction={
          <TouchableOpacity style={styles.addIconBtn} onPress={() => setShowAddModal(true)}>
            <Text style={styles.addIconText}>+</Text>
          </TouchableOpacity>
        }
      />

      <View style={styles.body}>
        {/* Thanh chọn nhanh thành viên gia đình */}
        <MemberSelectorBar style={{ marginHorizontal: spacing.md, marginTop: spacing.xs, marginBottom: spacing.xs }} />

        {loading && !refreshing ? (
          <LoadingState message="Đang tải lịch sử chỉ số sinh hiệu..." />
        ) : vitals.length === 0 ? (
          <EmptyState
            title="Chưa có dữ liệu lịch sử"
            description="Chưa tìm thấy chỉ số sinh hiệu nào cho thành viên này."
            actionTitle="+ Ghi nhận ngay"
            onAction={() => setShowAddModal(true)}
          />
        ) : (
          <FlatList
            data={historyVitals}
            keyExtractor={(item) => item.id}
            renderItem={renderVitalItem}
            contentContainerStyle={styles.listContent}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
            ListHeaderComponent={
              <View style={styles.chartSection}>
                {/* Trợ lý AI Cảnh báo Sức khỏe Chủ động */}
                <AIAssistantBubble
                  memberName={activeMember?.displayName || 'Thành viên'}
                  latestVital={vitals.length > 0 ? vitals[0] : null}
                  onRecordVital={() => setShowAddModal(true)}
                />

                {/* Banner Đánh giá Sinh hiệu chuẩn WHO từ AI */}
                <TouchableOpacity
                  style={styles.aiEvalBanner}
                  onPress={() => setShowAIVitalsModal(true)}
                  activeOpacity={0.85}
                >
                  <View style={styles.aiEvalBannerLeft}>
                    <Text style={styles.aiEvalBannerIcon}>🤖</Text>
                    <View>
                      <Text style={styles.aiEvalBannerTitle}>AI Đánh giá Sinh hiệu chuẩn WHO</Text>
                      <Text style={styles.aiEvalBannerSub}>
                        Phân tích tự động nguy cơ tim mạch, chuyển hóa & BMI
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.aiEvalBannerArrow}>Xem ›</Text>
                </TouchableOpacity>

                <TrendChart
                  title="Xu hướng chỉ số"
                  data={chartData}
                  unit={currentVitalOption.unit}
                  type="line"
                  onRangeChange={(range) => setTimeframe(range)}
                  headerRight={
                    <TouchableOpacity
                      style={styles.vitalTypeDropdownBtn}
                      onPress={() => setShowVitalTypeModal(true)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.vitalTypeDropdownText}>
                        {currentVitalOption.icon} {currentVitalOption.label}
                      </Text>
                      <Text style={styles.vitalTypeDropdownChevron}> ▾</Text>
                    </TouchableOpacity>
                  }
                />

                {/* Hàng tiêu đề Lịch sử đo ghi nhận & Nút Lọc theo ngày trên cùng 1 hàng */}
                <View style={styles.historyHeaderRow}>
                  <Text style={styles.historyListTitle}>Lịch sử đo ghi nhận:</Text>

                  <TouchableOpacity
                    style={[
                      styles.historyDateFilterBtn,
                      historyFilterMode !== 'all' && styles.historyDateFilterBtnActive,
                    ]}
                    onPress={() => setShowHistoryDateModal(true)}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.historyDateFilterText,
                        historyFilterMode !== 'all' && styles.historyDateFilterTextActive,
                      ]}
                    >
                      📅 {getHistoryFilterLabel()}
                    </Text>
                    <Text
                      style={[
                        styles.historyDateFilterChevron,
                        historyFilterMode !== 'all' && styles.historyDateFilterTextActive,
                      ]}
                    >
                      {' '}
                      ▾
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            }
            ListEmptyComponent={
              <View style={styles.filterEmptyCard}>
                <Text style={styles.filterEmptyText}>
                  Không tìm thấy bản ghi sinh hiệu cho ngày đã chọn ({getHistoryFilterLabel()}).
                </Text>
                <TouchableOpacity
                  style={styles.clearFilterChip}
                  onPress={() => {
                    setHistoryFilterMode('all');
                    setSelectedFilterDateObj(null);
                  }}
                >
                  <Text style={styles.clearFilterChipText}>Xem tất cả ngày</Text>
                </TouchableOpacity>
              </View>
            }
          />
        )}
      </View>

      {/* Modal 1: Chọn loại chỉ số vẽ biểu đồ */}
      <Modal
        visible={showVitalTypeModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowVitalTypeModal(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowVitalTypeModal(false)}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Chọn loại chỉ số thống kê</Text>
              <TouchableOpacity onPress={() => setShowVitalTypeModal(false)}>
                <Text style={styles.modalCloseText}>Đóng</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 320 }}>
              {VITAL_TYPE_OPTIONS.map((opt) => (
                <TouchableOpacity
                  key={opt.key}
                  style={[
                    styles.typeOptionItem,
                    selectedVitalType === opt.key && styles.typeOptionActive,
                  ]}
                  onPress={() => {
                    setSelectedVitalType(opt.key);
                    setShowVitalTypeModal(false);
                  }}
                >
                  <Text
                    style={[
                      styles.typeOptionText,
                      selectedVitalType === opt.key && styles.typeOptionTextActive,
                    ]}
                  >
                    {opt.icon} {opt.label} ({opt.unit})
                  </Text>
                  {selectedVitalType === opt.key && <Text style={styles.checkmarkIcon}>✓</Text>}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Modal 2: Lọc lịch sử đo theo ngày (Chọn trực tiếp qua lịch) */}
      <Modal
        visible={showHistoryDateModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowHistoryDateModal(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowHistoryDateModal(false)}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Lọc lịch sử đo theo ngày</Text>
              <TouchableOpacity onPress={() => setShowHistoryDateModal(false)}>
                <Text style={styles.modalCloseText}>Đóng</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
              <View style={styles.quickChipsRow}>
                <TouchableOpacity
                  style={[
                    styles.quickChip,
                    historyFilterMode === 'all' && styles.quickChipActive,
                  ]}
                  onPress={() => {
                    setHistoryFilterMode('all');
                    setSelectedFilterDateObj(null);
                    setShowHistoryDateModal(false);
                  }}
                >
                  <Text style={[styles.quickChipText, historyFilterMode === 'all' && styles.quickChipTextActive]}>
                    🌐 Tất cả ngày
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.quickChip,
                    historyFilterMode === 'today' && styles.quickChipActive,
                  ]}
                  onPress={() => {
                    setHistoryFilterMode('today');
                    setSelectedFilterDateObj(new Date());
                    setShowHistoryDateModal(false);
                  }}
                >
                  <Text style={[styles.quickChipText, historyFilterMode === 'today' && styles.quickChipTextActive]}>
                    ⏱ Hôm nay
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.quickChip,
                    historyFilterMode === 'yesterday' && styles.quickChipActive,
                  ]}
                  onPress={() => {
                    setHistoryFilterMode('yesterday');
                    const y = new Date();
                    y.setDate(y.getDate() - 1);
                    setSelectedFilterDateObj(y);
                    setShowHistoryDateModal(false);
                  }}
                >
                  <Text style={[styles.quickChipText, historyFilterMode === 'yesterday' && styles.quickChipTextActive]}>
                    📅 Hôm qua
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.quickChip,
                    historyFilterMode === '7d' && styles.quickChipActive,
                  ]}
                  onPress={() => {
                    setHistoryFilterMode('7d');
                    setShowHistoryDateModal(false);
                  }}
                >
                  <Text style={[styles.quickChipText, historyFilterMode === '7d' && styles.quickChipTextActive]}>
                    🗓 7 ngày qua
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.calendarHeaderSub}>Hoặc chạm chọn 1 ngày trực tiếp từ lịch:</Text>

              {/* Lịch trực quan chọn ngày trực tiếp */}
              {renderFilterCalendarMatrix()}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      <AIVitalsModal
        visible={showAIVitalsModal}
        onClose={() => setShowAIVitalsModal(false)}
        activeMember={activeMember}
        latestVitals={vitals.length > 0 ? vitals[0] : null}
      />
      <AddVitalModal
        visible={showAddModal}
        initialData={editingVital}
        onClose={() => {
          setShowAddModal(false);
          setEditingVital(null);
        }}
        onSuccess={() => {
          setEditingVital(null);
          fetchVitals();
        }}
      />
      <FamilyModal visible={showFamilyModal} onClose={() => setShowFamilyModal(false)} />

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
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  body: {
    flex: 1,
    paddingHorizontal: spacing.md,
  },
  addIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addIconText: {
    color: colors.textInverted,
    fontSize: 22,
    fontWeight: '600',
    lineHeight: 24,
  },
  listContent: {
    paddingVertical: spacing.md,
  },
  chartSection: {
    marginBottom: spacing.md,
  },
  aiEvalBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#EEF2FF',
    borderRadius: 14,
    padding: 12,
    marginTop: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#C7D2FE',
    ...shadows.small,
  },
  aiEvalBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  aiEvalBannerIcon: {
    fontSize: 24,
    marginRight: 10,
  },
  aiEvalBannerTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#3730A3',
  },
  aiEvalBannerSub: {
    fontSize: 11,
    color: '#4F46E5',
    marginTop: 2,
  },
  aiEvalBannerArrow: {
    fontSize: 13,
    fontWeight: '700',
    color: '#4F46E5',
    marginLeft: 8,
  },
  vitalTypeDropdownBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F5E9',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#C8E6C9',
  },
  vitalTypeDropdownText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#15803D',
  },
  vitalTypeDropdownChevron: {
    fontSize: 12,
    color: '#15803D',
  },
  historyHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  historyListTitle: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  historyDateFilterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  historyDateFilterBtnActive: {
    backgroundColor: '#E8F5E9',
    borderColor: '#C8E6C9',
  },
  historyDateFilterText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  historyDateFilterTextActive: {
    color: '#15803D',
    fontWeight: '700',
  },
  historyDateFilterChevron: {
    fontSize: 12,
    color: '#475569',
  },
  filterEmptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: 12,
  },
  filterEmptyText: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: 12,
  },
  clearFilterChip: {
    backgroundColor: '#E8F5E9',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  clearFilterChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#15803D',
  },
  historyCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  cardTopRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  threeDotsBtn: {
    paddingLeft: spacing.sm,
    paddingVertical: 2,
  },
  threeDotsIcon: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.textSecondary,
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
  dateText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginVertical: spacing.xs,
  },
  metricItem: {
    width: '50%',
    marginBottom: spacing.xs,
  },
  metricLabel: {
    ...typography.caption,
    color: colors.textMuted,
  },
  metricValue: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  unit: {
    ...typography.caption,
    fontWeight: 'normal',
    color: colors.textSecondary,
  },
  subNote: {
    ...typography.caption,
    fontSize: 10,
    color: colors.textMuted,
  },
  notesText: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    fontStyle: 'italic',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: spacing.md,
    maxHeight: '75%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2E8F0',
    marginBottom: spacing.xs,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  modalCloseText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#129477',
  },
  typeOptionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F1F5F9',
  },
  typeOptionActive: {
    backgroundColor: '#E8F5E9',
    borderRadius: 8,
  },
  typeOptionText: {
    fontSize: 15,
    color: '#0F172A',
  },
  typeOptionTextActive: {
    color: '#129477',
    fontWeight: '700',
  },
  checkmarkIcon: {
    fontSize: 16,
    fontWeight: '700',
    color: '#129477',
  },
  quickChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 12,
  },
  quickChip: {
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginRight: 6,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  quickChipActive: {
    backgroundColor: '#E8F5E9',
    borderColor: '#C8E6C9',
  },
  quickChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  quickChipTextActive: {
    color: '#15803D',
    fontWeight: '700',
  },
  calendarHeaderSub: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
    marginTop: 6,
    marginBottom: 8,
  },
  calendarContainer: {
    paddingVertical: 4,
  },
  calHeaderNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  calHeaderTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  calNavArrow: {
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  calNavArrowText: {
    fontSize: 20,
    fontWeight: '600',
    color: '#129477',
  },
  calWeekDaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2E8F0',
    marginBottom: 6,
  },
  calWeekDayText: {
    width: 36,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
    color: '#94A3B8',
  },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
  },
  calCellEmpty: {
    width: `${100 / 7}%`,
    height: 38,
  },
  calCell: {
    width: `${100 / 7}%`,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 19,
  },
  calCellSelected: {
    backgroundColor: '#129477',
  },
  calCellText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#0F172A',
  },
  calCellTextSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
