import React, { useState, useEffect, useCallback } from 'react';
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
} from 'react-native';
import { vaccineService } from '../../api/vaccine.service';
import { VaccineScheduleItem } from '../../types';
import { colors, typography, spacing, borderRadius } from '../../theme';

interface VaccineScheduleViewProps {
  memberId: string;
  memberName: string;
  canEdit?: boolean;
}

type StatusFilter = 'all' | 'upcoming' | 'overdue' | 'completed' | 'booster';

export const VaccineScheduleView: React.FC<VaccineScheduleViewProps> = ({
  memberId,
  memberName,
  canEdit = true,
}) => {
  const [schedules, setSchedules] = useState<VaccineScheduleItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [generating, setGenerating] = useState<boolean>(false);
  const [activeFilter, setActiveFilter] = useState<StatusFilter>('all');

  // Record modal
  const [selectedItem, setSelectedItem] = useState<VaccineScheduleItem | null>(null);
  const [administeredDate, setAdministeredDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [administeredLocation, setAdministeredLocation] = useState('Trung tâm tiêm chủng VNVC');
  const [batchNumber, setBatchNumber] = useState('');
  const [notes, setNotes] = useState('Bình thường, không sốt');
  const [savingRecord, setSavingRecord] = useState(false);

  const fetchVaccines = useCallback(async () => {
    if (!memberId) return;
    setLoading(true);
    try {
      const data = await vaccineService.getMemberSchedule(memberId);
      setSchedules(data);
    } catch (e) {
      console.warn('Lỗi lấy lịch tiêm chủng:', e);
    } finally {
      setLoading(false);
    }
  }, [memberId]);

  useEffect(() => {
    fetchVaccines();
  }, [fetchVaccines]);

  const handleGenerateSchedule = async () => {
    setGenerating(true);
    try {
      const data = await vaccineService.generateSchedule(memberId);
      Alert.alert(
        'Thành công',
        `Hệ thống y tế đã tự động khởi tạo ${data.length} mũi tiêm chủng chuẩn WHO/Bộ Y tế dựa theo ngày sinh của ${memberName}!`
      );
      fetchVaccines();
    } catch (e: any) {
      Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể tạo lộ trình tiêm chủng.');
    } finally {
      setGenerating(false);
    }
  };

  const handleOpenRecordModal = (item: VaccineScheduleItem) => {
    setSelectedItem(item);
    setAdministeredDate(item.administered_date || new Date().toISOString().split('T')[0]);
    setAdministeredLocation(item.administered_location || 'Trung tâm tiêm chủng VNVC');
    setBatchNumber(item.batch_number || '');
    setNotes(item.notes || 'Bình thường, theo dõi tại nhà tốt');
  };

  const handleSaveRecord = async () => {
    if (!selectedItem) return;
    setSavingRecord(true);
    try {
      await vaccineService.recordShot(selectedItem.id, {
        administeredDate,
        administeredLocation,
        batchNumber,
        notes,
        status: 'completed',
      });
      Alert.alert('Thành công', 'Đã lưu chứng nhận mũi tiêm thành công!');
      setSelectedItem(null);
      fetchVaccines();
    } catch (e: any) {
      Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể cập nhật mũi tiêm.');
    } finally {
      setSavingRecord(false);
    }
  };

  // Filter items
  const filteredItems = schedules.filter((item) => {
    const st = item.status;
    if (activeFilter === 'all') return true;
    if (activeFilter === 'upcoming') return st === 'upcoming' || st === 'scheduled';
    if (activeFilter === 'overdue') return st === 'overdue';
    if (activeFilter === 'completed') return st === 'completed';
    if (activeFilter === 'booster') return st === 'booster';
    return true;
  });

  // Calculate status counts
  const totalCount = schedules.length;
  const completedCount = schedules.filter((s) => s.status === 'completed').length;
  const overdueCount = schedules.filter((s) => s.status === 'overdue').length;
  const upcomingCount = schedules.filter((s) => s.status === 'upcoming' || s.status === 'scheduled').length;
  const boosterCount = schedules.filter((s) => s.status === 'booster').length;
  const completionPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.topBar}>
        <View style={styles.topBarLeft}>
          <Text style={styles.sectionHeading}>💉 Sổ Tiêm Chủng Chuẩn Y Tế</Text>
          <Text style={styles.sectionSubtitle}>
            Theo khuyến cáo Bộ Y tế & WHO cho {memberName}
          </Text>
        </View>
        {canEdit && (
          <TouchableOpacity
            style={styles.btnSync}
            onPress={handleGenerateSchedule}
            disabled={generating}
            activeOpacity={0.8}
          >
            {generating ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.btnSyncText}>⚡ Sinh Lịch Chuẩn</Text>
            )}
          </TouchableOpacity>
        )}
      </View>

      {/* KPI Card */}
      {totalCount > 0 && (
        <View style={styles.kpiCard}>
          <View style={styles.kpiItem}>
            <Text style={styles.kpiLabel}>Hoàn thành</Text>
            <Text style={[styles.kpiVal, { color: '#16A34A' }]}>
              {completedCount}/{totalCount}
            </Text>
          </View>
          <View style={styles.kpiDivider} />
          <View style={styles.kpiItem}>
            <Text style={styles.kpiLabel}>Đến hẹn</Text>
            <Text style={[styles.kpiVal, { color: '#0284C7' }]}>{upcomingCount}</Text>
          </View>
          <View style={styles.kpiDivider} />
          <View style={styles.kpiItem}>
            <Text style={styles.kpiLabel}>Quá hạn</Text>
            <Text style={[styles.kpiVal, { color: '#DC2626' }]}>{overdueCount}</Text>
          </View>
          <View style={styles.kpiDivider} />
          <View style={styles.kpiItem}>
            <Text style={styles.kpiLabel}>Độ phủ vaccine</Text>
            <Text style={[styles.kpiVal, { color: '#0D9488' }]}>{completionPct}%</Text>
          </View>
        </View>
      )}

      {/* Filter Pills */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filtersScroll}>
        {[
          { key: 'all', label: `Tất cả (${totalCount})` },
          { key: 'upcoming', label: `⏰ Đến hẹn (${upcomingCount})` },
          { key: 'overdue', label: `🚨 Quá hạn (${overdueCount})` },
          { key: 'completed', label: `✅ Đã tiêm (${completedCount})` },
          { key: 'booster', label: `🔄 Mũi nhắc (${boosterCount})` },
        ].map((f) => {
          const isActive = activeFilter === f.key;
          return (
            <TouchableOpacity
              key={f.key}
              style={[styles.filterPill, isActive && styles.filterPillActive]}
              onPress={() => setActiveFilter(f.key as StatusFilter)}
              activeOpacity={0.8}
            >
              <Text style={[styles.filterPillText, isActive && styles.filterPillTextActive]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Content */}
      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.loadingText}>Đang tải sổ tiêm chủng...</Text>
        </View>
      ) : totalCount === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyIcon}>💉</Text>
          <Text style={styles.emptyTitle}>Chưa có lịch tiêm chủng cho thành viên này</Text>
          <Text style={styles.emptyDesc}>
            Hệ thống sẽ tự động tính toán toàn bộ phác đồ tiêm chủng chuẩn quốc gia (từ sơ sinh, trẻ nhỏ đến người cao tuổi) dựa theo ngày sinh của {memberName}.
          </Text>
          {canEdit && (
            <TouchableOpacity
              style={styles.btnGenerateLarge}
              onPress={handleGenerateSchedule}
              disabled={generating}
            >
              <Text style={styles.btnGenerateLargeText}>⚡ Tự Động Sinh Lịch Tiêm Chủng Chuẩn</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : filteredItems.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>Không có mũi tiêm nào theo bộ lọc này</Text>
          <TouchableOpacity onPress={() => setActiveFilter('all')}>
            <Text style={styles.btnResetFilter}>Xem tất cả</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false}>
          {filteredItems.map((item) => {
            const isDone = item.status === 'completed';
            const isOverdue = item.status === 'overdue';
            const isUpcoming = item.status === 'upcoming' || item.status === 'scheduled';
            const isBooster = item.status === 'booster';

            return (
              <View
                key={item.id}
                style={[
                  styles.vaccineCard,
                  isDone && styles.cardDone,
                  isOverdue && styles.cardOverdue,
                ]}
              >
                <View style={styles.cardHeader}>
                  <View style={styles.cardTitleWrap}>
                    <Text style={styles.vaccineName}>{item.vaccine_name}</Text>
                    <Text style={styles.diseasePrevent}>
                      🛡️ Phòng: {item.disease_prevented}
                    </Text>
                  </View>
                  <View style={styles.statusBadgeWrap}>
                    <View
                      style={[
                        styles.statusBadge,
                        isDone
                          ? styles.badgeDone
                          : isOverdue
                          ? styles.badgeOverdue
                          : styles.badgeUpcoming,
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusBadgeText,
                          isDone
                            ? styles.badgeDoneText
                            : isOverdue
                            ? styles.badgeOverdueText
                            : styles.badgeUpcomingText,
                        ]}
                      >
                        {isDone
                          ? '✅ Đã tiêm'
                          : isOverdue
                          ? '🚨 Quá hạn'
                          : isUpcoming
                          ? '⏰ Đến hẹn'
                          : '🔄 Mũi nhắc'}
                      </Text>
                    </View>
                    {isBooster && (
                      <View style={styles.boosterBadge}>
                        <Text style={styles.boosterBadgeText}>🔄 Mũi nhắc</Text>
                      </View>
                    )}
                  </View>
                </View>

                {/* Details row */}
                <View style={styles.detailsRow}>
                  <Text style={styles.detailText}>
                    🎯 Mũi:{' '}
                    <Text style={styles.boldText}>
                      {item.dose_name || `Mũi #${item.dose_order}`}
                    </Text>{' '}
                    • Nhóm tuổi:{' '}
                    <Text style={styles.boldText}>
                      {item.target_age_group || `${item.target_age_months || 0} tháng`}
                    </Text>
                  </Text>
                  <Text style={styles.detailText}>
                    📅 Hẹn tiêm:{' '}
                    <Text style={styles.boldText}>{item.scheduled_date}</Text>
                  </Text>
                </View>

                {/* If administered, show details */}
                {isDone && (
                  <View style={styles.administeredBox}>
                    <Text style={styles.administeredText}>
                      ✓ Ngày tiêm: {item.administered_date}
                    </Text>
                    {item.administered_location && (
                      <Text style={styles.administeredText}>
                        🏥 Cơ sở: {item.administered_location}
                      </Text>
                    )}
                    {item.batch_number && (
                      <Text style={styles.administeredText}>
                        🏷️ Lô vắc xin: {item.batch_number}
                      </Text>
                    )}
                    {item.notes && (
                      <Text style={styles.reactionText}>
                        Ghi chú: {item.notes}
                      </Text>
                    )}
                  </View>
                )}

                {/* Action button */}
                {canEdit && (
                  <View style={styles.actionRow}>
                    <TouchableOpacity
                      style={[
                        styles.btnAction,
                        isDone ? styles.btnActionEdit : styles.btnActionRecord,
                      ]}
                      onPress={() => handleOpenRecordModal(item)}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.btnActionTextCustom,
                          isDone ? styles.btnActionTextEdit : styles.btnActionTextRecord,
                        ]}
                      >
                        {isDone ? '📝 Cập nhật chứng nhận' : '💉 Ghi nhận đã tiêm'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          })}
        </ScrollView>
      )}

      {/* Record Modal */}
      <Modal visible={Boolean(selectedItem)} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                Ghi Nhận Mũi Tiêm: {selectedItem?.vaccine_name}
              </Text>
              <TouchableOpacity onPress={() => setSelectedItem(null)}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll}>
              <Text style={styles.fieldLabel}>Mũi tiêm số</Text>
              <Text style={styles.readOnlyText}>
                {selectedItem?.dose_name} ({selectedItem?.target_age_group})
              </Text>

              <Text style={styles.fieldLabel}>Ngày tiêm thực tế (YYYY-MM-DD) (*)</Text>
              <TextInput
                style={styles.input}
                value={administeredDate}
                onChangeText={setAdministeredDate}
                placeholder="2026-10-07"
              />

              <Text style={styles.fieldLabel}>Cơ sở / Điểm tiêm chủng (*)</Text>
              <TextInput
                style={styles.input}
                value={administeredLocation}
                onChangeText={setAdministeredLocation}
                placeholder="Ví dụ: Trung tâm tiêm chủng VNVC, Trạm Y Tế..."
              />

              <Text style={styles.fieldLabel}>Số lô sản xuất của vắc xin (Lot No.)</Text>
              <TextInput
                style={styles.input}
                value={batchNumber}
                onChangeText={setBatchNumber}
                placeholder="Ví dụ: ABX94819"
              />

              <Text style={styles.fieldLabel}>Theo dõi phản ứng sau tiêm</Text>
              <TextInput
                style={[styles.input, { height: 60 }]}
                value={notes}
                onChangeText={setNotes}
                placeholder="Bình thường / Sốt nhẹ 37.8 độ / Hơi sưng đau vết tiêm..."
                multiline
              />
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.btnCancel}
                onPress={() => setSelectedItem(null)}
              >
                <Text style={styles.btnCancelText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.btnConfirm}
                onPress={handleSaveRecord}
                disabled={savingRecord}
              >
                {savingRecord ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.btnConfirmText}>Xác Nhận Đã Tiêm</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    paddingHorizontal: 4,
  },
  topBarLeft: {
    flex: 1,
    marginRight: 8,
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  sectionSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  btnSync: {
    backgroundColor: '#0D9488',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  btnSyncText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  kpiCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 10,
  },
  kpiItem: {
    flex: 1,
    alignItems: 'center',
  },
  kpiDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
  },
  kpiLabel: {
    fontSize: 10,
    color: '#64748B',
    marginBottom: 2,
  },
  kpiVal: {
    fontSize: 13,
    fontWeight: '700',
  },
  filtersScroll: {
    maxHeight: 38,
    marginBottom: 10,
  },
  filterPill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginRight: 6,
  },
  filterPillActive: {
    backgroundColor: '#0D9488',
  },
  filterPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  filterPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  loadingBox: {
    padding: 30,
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 8,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginVertical: 12,
  },
  emptyIcon: {
    fontSize: 40,
    marginBottom: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 4,
    textAlign: 'center',
  },
  emptyDesc: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  btnGenerateLarge: {
    backgroundColor: '#0D9488',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  btnGenerateLargeText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  btnResetFilter: {
    fontSize: 13,
    color: '#0D9488',
    fontWeight: '600',
    marginTop: 8,
  },
  vaccineCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardDone: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  cardOverdue: {
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  cardTitleWrap: {
    flex: 1,
    marginRight: 6,
  },
  vaccineName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  diseasePrevent: {
    fontSize: 11,
    color: '#0D9488',
    marginTop: 2,
    fontWeight: '500',
  },
  statusBadgeWrap: {
    alignItems: 'flex-end',
    gap: 4,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeDone: {
    backgroundColor: '#DCFCE7',
  },
  badgeDoneText: {
    color: '#15803D',
    fontSize: 11,
    fontWeight: '700',
  },
  badgeOverdue: {
    backgroundColor: '#FEE2E2',
  },
  badgeOverdueText: {
    color: '#B91C1C',
    fontSize: 11,
    fontWeight: '700',
  },
  badgeUpcoming: {
    backgroundColor: '#E0F2FE',
  },
  badgeUpcomingText: {
    color: '#0369A1',
    fontSize: 11,
    fontWeight: '700',
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  boosterBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  boosterBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#B45309',
  },
  detailsRow: {
    marginTop: 2,
    gap: 2,
  },
  detailText: {
    fontSize: 11,
    color: '#64748B',
  },
  boldText: {
    fontWeight: '700',
    color: '#1E293B',
  },
  administeredBox: {
    marginTop: 8,
    padding: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#DCFCE7',
    gap: 2,
  },
  administeredText: {
    fontSize: 11,
    color: '#15803D',
  },
  reactionText: {
    fontSize: 10,
    color: '#64748B',
    fontStyle: 'italic',
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  btnAction: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  btnActionRecord: {
    backgroundColor: '#0D9488',
  },
  btnActionEdit: {
    backgroundColor: '#F1F5F9',
  },
  btnActionTextCustom: {
    fontSize: 11,
    fontWeight: '600',
  },
  btnActionTextRecord: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  btnActionTextEdit: {
    color: '#475569',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '90%',
    padding: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    flex: 1,
  },
  modalClose: {
    fontSize: 18,
    color: '#64748B',
    padding: 4,
  },
  modalScroll: {
    maxHeight: 400,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 4,
    marginTop: 8,
  },
  readOnlyText: {
    fontSize: 13,
    color: '#0D9488',
    fontWeight: '700',
    marginBottom: 4,
  },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0F172A',
  },
  modalFooter: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  btnCancel: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  btnCancelText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  btnConfirm: {
    flex: 2,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#0D9488',
    alignItems: 'center',
  },
  btnConfirmText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
