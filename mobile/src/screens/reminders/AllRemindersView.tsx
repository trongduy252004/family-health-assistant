import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, TextInput } from 'react-native';
import { Reminder, ReminderType } from '../../types';
import { remindersService } from '../../api/reminders.service';
import { useFamily } from '../../context/FamilyContext';
import { getReminderDateRange, isReminderActiveOnDate } from '../../utils/datetime';

import { AppIcon, withIcons } from '../../components/common/AppIcon';
/**
 * Hiển thị TOÀN BỘ lịch nhắc (không giới hạn theo ngày đang chọn):
 *  - Phạm vi: thành viên đang chọn hoặc cả gia đình
 *  - Lọc theo loại (thuốc / khám / đo chỉ số / tiêm chủng / khác) và tìm kiếm theo tên
 *  - Nhóm theo trạng thái: Đang diễn ra · Sắp tới · Tạm dừng · Đã kết thúc
 *  - Mỗi lịch hiển thị lần nhắc kế tiếp, giờ nhắc, tần suất và khoảng thời gian áp dụng
 */

type TypeFilter = 'all' | 'medication' | 'appointment' | 'vital_check' | 'vaccination' | 'other';
type GroupKey = 'ongoing' | 'upcoming' | 'paused' | 'ended';

interface ReminderWithOwner extends Reminder {
  __memberName?: string;
}

interface Props {
  memberId?: string;
  memberName?: string;
  reminders: Reminder[];
  canEdit: boolean;
  onViewDetails: (r: Reminder) => void;
  onEdit: (r: Reminder) => void;
  onDelete: (r: Reminder) => void;
}

const TYPE_META: Record<string, { icon: string; label: string; color: string }> = {
  medication: { icon: '💊', label: 'Uống thuốc', color: '#10B981' },
  buy_medicine: { icon: '🛒', label: 'Mua thuốc', color: '#6B7280' },
  appointment: { icon: '🏥', label: 'Khám bệnh', color: '#F59E0B' },
  checkup: { icon: '🩺', label: 'Tái khám', color: '#F59E0B' },
  vital_check: { icon: '❤️', label: 'Đo chỉ số', color: '#8B5CF6' },
  vaccination: { icon: '💉', label: 'Tiêm chủng', color: '#0284C7' },
  other: { icon: '🔔', label: 'Khác', color: '#6B7280' },
};

const TYPE_FILTERS: { key: TypeFilter; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'medication', label: '💊 Thuốc' },
  { key: 'appointment', label: '🏥 Khám' },
  { key: 'vital_check', label: '❤️ Đo chỉ số' },
  { key: 'vaccination', label: '💉 Tiêm' },
  { key: 'other', label: '🔔 Khác' },
];

const GROUP_META: Record<GroupKey, { title: string; color: string }> = {
  ongoing: { title: 'Đang diễn ra', color: '#129477' },
  upcoming: { title: 'Sắp tới', color: '#0284C7' },
  paused: { title: 'Tạm dừng', color: '#94A3B8' },
  ended: { title: 'Đã kết thúc', color: '#64748B' },
};

const DAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

const pad = (n: number) => String(n).padStart(2, '0');
const fmtDate = (d?: Date) => (d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` : '');
const hhmm = (t?: string) => (t?.match(/\d{2}:\d{2}/)?.[0] || (t || '').slice(0, 5));
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

const matchesTypeFilter = (r: Reminder, f: TypeFilter): boolean => {
  if (f === 'all') return true;
  if (f === 'appointment') return r.reminder_type === 'appointment' || r.reminder_type === 'checkup';
  if (f === 'other') return r.reminder_type === 'other' || r.reminder_type === 'buy_medicine';
  return r.reminder_type === (f as ReminderType);
};

const frequencyText = (r: Reminder): string => {
  switch (r.frequency_type) {
    case 'none':
      return 'Một lần';
    case 'daily':
      return 'Hằng ngày';
    case 'weekly': {
      const { startDate } = getReminderDateRange(r);
      return startDate ? `Hằng tuần (${DAY_SHORT[startDate.getDay()]})` : 'Hằng tuần';
    }
    case 'monthly': {
      const { startDate } = getReminderDateRange(r);
      return startDate ? `Hằng tháng (ngày ${startDate.getDate()})` : 'Hằng tháng';
    }
    case 'custom': {
      const days = (r.custom_days || []).slice().sort();
      return days.length ? `Các ngày ${days.map((d) => DAY_SHORT[d]).join(', ')}` : 'Tuỳ chỉnh';
    }
    default:
      return 'Hằng ngày';
  }
};

/** Tìm lần nhắc kế tiếp trong vòng 1 năm tới. */
const findNextOccurrence = (r: Reminder, now: Date): Date | null => {
  const times = (r.reminder_times || []).map(hhmm).filter(Boolean).sort();
  const slotTimes = times.length ? times : ['08:00'];
  const today = startOfDay(now);
  for (let i = 0; i <= 366; i++) {
    const day = new Date(today);
    day.setDate(day.getDate() + i);
    if (!isReminderActiveOnDate(r, day)) continue;
    for (const t of slotTimes) {
      const [h, m] = t.split(':').map(Number);
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h || 0, m || 0);
      if (at.getTime() >= now.getTime() - 60 * 1000) return at;
    }
  }
  return null;
};

const relativeNextText = (at: Date, now: Date): string => {
  const diffDays = Math.round((startOfDay(at).getTime() - startOfDay(now).getTime()) / 86400000);
  const time = `${pad(at.getHours())}:${pad(at.getMinutes())}`;
  if (diffDays === 0) return `Hôm nay, ${time}`;
  if (diffDays === 1) return `Ngày mai, ${time}`;
  if (diffDays < 7) return `${DAY_SHORT[at.getDay()]} ${fmtDate(at).slice(0, 5)}, ${time} (còn ${diffDays} ngày)`;
  return `${fmtDate(at)}, ${time} (còn ${diffDays} ngày)`;
};

export const AllRemindersView: React.FC<Props> = ({
  memberId,
  memberName,
  reminders,
  canEdit,
  onViewDetails,
  onEdit,
  onDelete,
}) => {
  const { families, canOperateMember } = useFamily();
  const [scope, setScope] = useState<'member' | 'family'>('member');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [search, setSearch] = useState('');
  const [familyReminders, setFamilyReminders] = useState<ReminderWithOwner[]>([]);
  const [loadingFamily, setLoadingFamily] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<GroupKey, boolean>>({
    ongoing: false,
    upcoming: false,
    paused: true,
    ended: true,
  });

  // Các thành viên cùng nhóm gia đình với thành viên đang chọn
  const familyMembers = useMemo(() => {
    const current = families.find((f) => f.member_id === memberId);
    const familyId = current?.family_id;
    return families.filter((f) => (familyId ? f.family_id === familyId : true));
  }, [families, memberId]);

  const fetchFamilyReminders = useCallback(async () => {
    setLoadingFamily(true);
    try {
      const results = await Promise.all(
        familyMembers.map(async (m) => {
          try {
            const list = await remindersService.getMemberReminders(m.member_id);
            return (list || []).map((r) => ({ ...r, family_member_id: r.family_member_id || m.member_id, __memberName: m.display_name }));
          } catch {
            return [] as ReminderWithOwner[];
          }
        })
      );
      setFamilyReminders(results.flat());
    } finally {
      setLoadingFamily(false);
    }
  }, [familyMembers]);

  useEffect(() => {
    if (scope === 'family') fetchFamilyReminders();
  }, [scope, fetchFamilyReminders]);

  const source: ReminderWithOwner[] = useMemo(
    () => (scope === 'family' ? familyReminders : reminders.map((r) => ({ ...r, __memberName: memberName }))),
    [scope, familyReminders, reminders, memberName]
  );

  const now = new Date();
  const today = startOfDay(now);

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const groups: Record<GroupKey, { r: ReminderWithOwner; next: Date | null; start?: Date; end?: Date }[]> = {
      ongoing: [],
      upcoming: [],
      paused: [],
      ended: [],
    };

    source
      .filter((r) => matchesTypeFilter(r, typeFilter))
      .filter((r) => !q || r.title?.toLowerCase().includes(q) || r.notes?.toLowerCase().includes(q) || r.__memberName?.toLowerCase().includes(q))
      .forEach((r) => {
        const { startDate, endDate } = getReminderDateRange(r);
        if (r.is_active === false) {
          groups.paused.push({ r, next: null, start: startDate, end: endDate });
          return;
        }
        const next = findNextOccurrence(r, now);
        if (!next) {
          groups.ended.push({ r, next: null, start: startDate, end: endDate });
        } else if (startDate && startOfDay(startDate).getTime() > today.getTime()) {
          groups.upcoming.push({ r, next, start: startDate, end: endDate });
        } else {
          groups.ongoing.push({ r, next, start: startDate, end: endDate });
        }
      });

    groups.ongoing.sort((a, b) => (a.next?.getTime() || 0) - (b.next?.getTime() || 0));
    groups.upcoming.sort((a, b) => (a.next?.getTime() || 0) - (b.next?.getTime() || 0));
    groups.ended.sort((a, b) => (b.end?.getTime() || b.start?.getTime() || 0) - (a.end?.getTime() || a.start?.getTime() || 0));
    groups.paused.sort((a, b) => (a.r.title || '').localeCompare(b.r.title || ''));
    return groups;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, typeFilter, search]);

  const total = grouped.ongoing.length + grouped.upcoming.length + grouped.paused.length + grouped.ended.length;
  const todayCount = grouped.ongoing.filter((g) => g.next && startOfDay(g.next).getTime() === today.getTime()).length;

  const renderItem = (entry: { r: ReminderWithOwner; next: Date | null; start?: Date; end?: Date }, group: GroupKey) => {
    const { r, next, start, end } = entry;
    const meta = TYPE_META[r.reminder_type] || TYPE_META.other;
    const times = (r.reminder_times || []).map(hhmm).filter(Boolean).sort();
    const ownerId = r.family_member_id || memberId;
    const editable = canEdit && (scope === 'member' || canOperateMember(ownerId));
    const isOneDay = r.frequency_type === 'none' || r.reminder_type === 'appointment' || r.reminder_type === 'checkup';
    const dateRange = isOneDay
      ? fmtDate(start || end)
      : start && end
        ? `${fmtDate(start)} → ${fmtDate(end)}`
        : start
          ? `Từ ${fmtDate(start)} (không giới hạn)`
          : '';

    return (
      <TouchableOpacity
        key={`${r.id}`}
        style={[styles.itemCard, { borderLeftColor: meta.color }, group !== 'ongoing' && group !== 'upcoming' && styles.itemCardDim]}
        activeOpacity={0.8}
        onPress={() => onViewDetails(r)}
      >
        <View style={styles.itemHeader}>
          <AppIcon name={meta.icon} style={styles.itemIcon} standalone />
          <View style={{ flex: 1 }}>
            <Text style={styles.itemTitle} numberOfLines={2}>
              {withIcons(r.title)}
            </Text>
            <Text style={styles.itemSub}>
              {r.custom_type_label || meta.label} · {frequencyText(r)}
              {withIcons(scope === 'family' && r.__memberName ? ` · 👤 ${r.__memberName}` : '')}
            </Text>
          </View>
        </View>

        {times.length > 0 && (
          <View style={styles.timeChipsRow}>
            {times.map((t) => (
              <View key={t} style={styles.timeChip}>
                <Text style={styles.timeChipText}><AppIcon name="alarm" /> {t}</Text>
              </View>
            ))}
          </View>
        )}

        {!!dateRange && <Text style={styles.itemMeta}><AppIcon name="calendar-month-outline" /> {dateRange}</Text>}
        {next && <Text style={[styles.itemNext, { color: GROUP_META[group].color }]}>▶ Lần nhắc tới: {relativeNextText(next, now)}</Text>}

        {editable && scope === 'member' && (
          <View style={styles.itemActions}>
            <TouchableOpacity style={styles.actionBtn} onPress={() => onEdit(r)}>
              <Text style={styles.actionBtnText}><AppIcon name="pencil-outline" /> Sửa</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.actionBtn, styles.actionBtnDanger]} onPress={() => onDelete(r)}>
              <Text style={[styles.actionBtnText, { color: '#DC2626' }]}><AppIcon name="trash-can-outline" /> Xoá</Text>
            </TouchableOpacity>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <View>
      {/* Phạm vi hiển thị */}
      <View style={styles.scopeRow}>
        {(['member', 'family'] as const).map((s) => (
          <TouchableOpacity
            key={s}
            style={[styles.scopeBtn, scope === s && styles.scopeBtnActive]}
            onPress={() => setScope(s)}
            activeOpacity={0.8}
          >
            <Text style={[styles.scopeBtnText, scope === s && styles.scopeBtnTextActive]}>
              {withIcons(s === 'member' ? `👤 ${memberName || 'Thành viên'}` : `👨‍👩‍👧 Cả gia đình (${familyMembers.length})`)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Tóm tắt */}
      <View style={styles.summaryRow}>
        <View style={styles.summaryBox}>
          <Text style={styles.summaryNum}>{total}</Text>
          <Text style={styles.summaryLabel}>Tổng lịch</Text>
        </View>
        <View style={styles.summaryBox}>
          <Text style={[styles.summaryNum, { color: '#129477' }]}>{grouped.ongoing.length}</Text>
          <Text style={styles.summaryLabel}>Đang diễn ra</Text>
        </View>
        <View style={styles.summaryBox}>
          <Text style={[styles.summaryNum, { color: '#F59E0B' }]}>{todayCount}</Text>
          <Text style={styles.summaryLabel}>Còn hôm nay</Text>
        </View>
        <View style={styles.summaryBox}>
          <Text style={[styles.summaryNum, { color: '#0284C7' }]}>{grouped.upcoming.length}</Text>
          <Text style={styles.summaryLabel}>Sắp tới</Text>
        </View>
      </View>

      <TextInput
        style={styles.searchInput}
        placeholder="🔍 Tìm theo tên thuốc, lịch khám, ghi chú..."
        placeholderTextColor="#94A3B8"
        value={search}
        onChangeText={setSearch}
      />

      <View style={styles.filterRow}>
        {TYPE_FILTERS.map((f) => (
          <TouchableOpacity
            key={f.key}
            style={[styles.filterChip, typeFilter === f.key && styles.filterChipActive]}
            onPress={() => setTypeFilter(f.key)}
            activeOpacity={0.8}
          >
            <Text style={[styles.filterChipText, typeFilter === f.key && styles.filterChipTextActive]}>{withIcons(f.label)}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {scope === 'family' && loadingFamily ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator color="#129477" />
          <Text style={styles.loadingText}>Đang tải lịch nhắc của cả gia đình...</Text>
        </View>
      ) : total === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>Chưa có lịch nhắc nào phù hợp.</Text>
        </View>
      ) : (
        (Object.keys(GROUP_META) as GroupKey[]).map((g) =>
          grouped[g].length === 0 ? null : (
            <View key={g} style={styles.groupSection}>
              <TouchableOpacity
                style={styles.groupHeader}
                onPress={() => setCollapsed((prev) => ({ ...prev, [g]: !prev[g] }))}
                activeOpacity={0.7}
              >
                <View style={[styles.groupDot, { backgroundColor: GROUP_META[g].color }]} />
                <Text style={styles.groupTitle}>
                  {withIcons(GROUP_META[g].title)} ({grouped[g].length})
                </Text>
                <Text style={styles.groupChevron}>{collapsed[g] ? '▸' : '▾'}</Text>
              </TouchableOpacity>
              {!collapsed[g] && grouped[g].map((entry) => renderItem(entry, g))}
            </View>
          )
        )
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  scopeRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  scopeBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  scopeBtnActive: { backgroundColor: '#E6F4F1', borderColor: '#129477' },
  scopeBtnText: { fontSize: 13, fontWeight: '600', color: '#475569' },
  scopeBtnTextActive: { color: '#0e745d' },
  summaryRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  summaryBox: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  summaryNum: { fontSize: 20, fontWeight: '800', color: '#0F172A' },
  summaryLabel: { fontSize: 11, color: '#64748B', marginTop: 2, textAlign: 'center' },
  searchInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
    marginBottom: 10,
  },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterChipActive: { backgroundColor: '#129477', borderColor: '#129477' },
  filterChipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  filterChipTextActive: { color: '#FFFFFF' },
  groupSection: { marginBottom: 12 },
  groupHeader: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  groupDot: { width: 10, height: 10, borderRadius: 5, marginRight: 8 },
  groupTitle: { flex: 1, fontSize: 15, fontWeight: '700', color: '#0F172A' },
  groupChevron: { fontSize: 16, color: '#64748B' },
  itemCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderLeftWidth: 4,
  },
  itemCardDim: { opacity: 0.72 },
  itemHeader: { flexDirection: 'row', alignItems: 'flex-start' },
  itemIcon: { fontSize: 22, marginRight: 10, marginTop: 2 },
  itemTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  itemSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  timeChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  timeChip: { backgroundColor: '#F0FDFA', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  timeChipText: { fontSize: 12, color: '#0D9488', fontWeight: '600' },
  itemMeta: { fontSize: 12, color: '#475569', marginTop: 6 },
  itemNext: { fontSize: 12, fontWeight: '700', marginTop: 4 },
  itemActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  actionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  actionBtnDanger: { backgroundColor: '#FEF2F2' },
  actionBtnText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  loadingBox: { alignItems: 'center', paddingVertical: 24 },
  loadingText: { marginTop: 8, color: '#64748B', fontSize: 13 },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyText: { color: '#64748B', fontSize: 14 },
});
