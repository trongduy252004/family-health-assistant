import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Image } from 'react-native';
import { remindersService } from '../../api/reminders.service';
import { useSeniorMode } from '../../context/SeniorModeContext';
import { MyFamilyItem, Reminder } from '../../types';
import { isReminderActiveOnDate } from '../../utils/datetime';
import { REMINDER_COLORS, getReminderColorCategory } from '../../utils/reminderColors';
import { AppIcon, withIcons } from '../common/AppIcon';

interface Props {
  members: MyFamilyItem[];
  /** Tên hiển thị cho từng thành viên (ví dụ "Bạn" với tài khoản đang đăng nhập) */
  labelFor?: (m: MyFamilyItem) => string;
  avatarFor?: (m: MyFamilyItem) => string | null | undefined;
  refreshKey?: number | string;
  /** Chạm vào một thành viên: chuyển sang thành viên đó và mở lịch nhắc */
  onOpenMember?: (memberId: string) => void;
}

type SlotStatus = 'done' | 'skipped' | 'late' | 'upcoming';
interface Slot {
  key: string;
  title: string;
  time: string;
  status: SlotStatus;
  color: string;
}
interface MemberSummary {
  member: MyFamilyItem;
  slots: Slot[];
  done: number;
  next?: Slot;
}

const pad = (n: number) => String(n).padStart(2, '0');
const DAY_NAMES = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const clockOf = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

const rateColor = (rate: number | null) =>
  rate === null ? '#94A3B8' : rate >= 90 ? '#059669' : rate >= 60 ? '#0D9488' : rate >= 30 ? '#D97706' : '#DC2626';

const STATUS_META: Record<SlotStatus, { label: string; color: string; bg: string }> = {
  done: { label: 'Đã xong', color: '#047857', bg: '#D1FAE5' },
  skipped: { label: 'Bỏ qua', color: '#B45309', bg: '#FEF3C7' },
  late: { label: 'Quá giờ', color: '#B91C1C', bg: '#FEE2E2' },
  upcoming: { label: 'Sắp tới', color: '#475569', bg: '#F1F5F9' },
};

/** Tính các lượt nhắc trong hôm nay của một thành viên, kèm trạng thái theo nhật ký */
const buildTodaySlots = (reminders: Reminder[], now: Date): Slot[] => {
  const today = dateKey(now);
  const nowClock = clockOf(now);
  return reminders
    .filter((r) => r.is_active !== false && isReminderActiveOnDate(r, now))
    .flatMap((r) =>
      (r.reminder_times?.length ? r.reminder_times : ['08:00']).map((t) => {
        const time = t.match(/\d{1,2}:\d{2}/)?.[0]?.padStart(5, '0') || '08:00';
        const log = (r.recent_logs || []).find((l) => {
          const at = new Date(l.scheduled_time || l.action_time);
          return !isNaN(at.getTime()) && dateKey(at) === today && clockOf(at) === time;
        });
        const status: SlotStatus =
          log?.status === 'completed' ? 'done' : log?.status === 'skipped' ? 'skipped' : time < nowClock ? 'late' : 'upcoming';
        return {
          key: `${r.id}_${time}`,
          title: r.title || 'Lịch nhắc',
          time,
          status,
          color: REMINDER_COLORS[getReminderColorCategory(r)],
        };
      })
    )
    .sort((a, b) => a.time.localeCompare(b.time));
};

export const FamilyTodayRemindersCard: React.FC<Props> = ({ members, labelFor, avatarFor, refreshKey, onOpenMember }) => {
  const { scaleFont } = useSeniorMode();
  const [data, setData] = useState<Record<string, Reminder[]>>({});
  const [loading, setLoading] = useState(false);
  // Chỉ mở chi tiết của một thành viên được chọn để thẻ gọn gàng
  const [openMemberId, setOpenMemberId] = useState<string | null>(null);

  const memberIds = useMemo(() => Array.from(new Set(members.map((m) => m.member_id))).join(','), [members]);

  const load = useCallback(async () => {
    const ids = memberIds ? memberIds.split(',') : [];
    if (ids.length === 0) return;
    setLoading(true);
    // Thành viên nào không có quyền xem thì bỏ qua, không làm hỏng cả thẻ
    const results = await Promise.allSettled(ids.map((id) => remindersService.getMemberReminders(id)));
    const next: Record<string, Reminder[]> = {};
    results.forEach((r, i) => {
      if (r.status === 'fulfilled' && Array.isArray(r.value)) next[ids[i]] = r.value;
    });
    setData(next);
    setLoading(false);
  }, [memberIds]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const summaries: MemberSummary[] = useMemo(() => {
    const now = new Date();
    const seen = new Set<string>();
    return members
      .filter((m) => {
        if (seen.has(m.member_id) || !data[m.member_id]) return false;
        seen.add(m.member_id);
        return true;
      })
      .map((m) => {
        const slots = buildTodaySlots(data[m.member_id], now);
        return {
          member: m,
          slots,
          done: slots.filter((s) => s.status === 'done').length,
          next: slots.find((s) => s.status === 'upcoming') || slots.find((s) => s.status === 'late'),
        };
      })
      // Thành viên còn nhiều lượt chưa xong lên trước
      .sort((a, b) => b.slots.length - b.done - (a.slots.length - a.done) || b.slots.length - a.slots.length);
  }, [members, data]);

  const total = summaries.reduce((n, s) => n + s.slots.length, 0);
  const done = summaries.reduce((n, s) => n + s.done, 0);
  const lateCount = summaries.reduce((n, s) => n + s.slots.filter((x) => x.status === 'late').length, 0);
  const upcomingCount = summaries.reduce((n, s) => n + s.slots.filter((x) => x.status === 'upcoming').length, 0);
  const rate = total > 0 ? Math.round((done / total) * 100) : null;
  const color = rateColor(rate);
  const now = new Date();
  const dayLabel = `${DAY_NAMES[now.getDay()]}, ${pad(now.getDate())}/${pad(now.getMonth() + 1)}`;

  if (members.length === 0) return null;

  return (
    <View style={styles.card}>
      {/* Tiêu đề: tên thẻ, ngày hôm nay và tổng số lượt đã xong */}
      <View style={styles.header}>
        <View style={styles.headerIcon}>
          <AppIcon name="account-group-outline" size={20} color="#0F766E" standalone />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { fontSize: scaleFont(15) }]}>Lịch nhắc hôm nay</Text>
          <Text style={styles.headerSub}>Cả nhà · {dayLabel}</Text>
        </View>
        {loading ? (
          <ActivityIndicator size="small" color="#129477" />
        ) : (
          <View style={styles.headerCount}>
            <Text style={[styles.headerCountNum, { color }]}>
              {done}
              <Text style={styles.headerCountTotal}>/{total}</Text>
            </Text>
            <Text style={styles.headerCountLabel}>đã xong</Text>
          </View>
        )}
      </View>

      {total > 0 ? (
        <>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${rate ?? 0}%`, backgroundColor: color }]} />
          </View>
          <View style={styles.statRow}>
            <View style={[styles.statChip, { backgroundColor: STATUS_META.done.bg }]}>
              <Text style={[styles.statText, { color: STATUS_META.done.color }]}>{done} đã xong</Text>
            </View>
            {lateCount > 0 && (
              <View style={[styles.statChip, { backgroundColor: STATUS_META.late.bg }]}>
                <Text style={[styles.statText, { color: STATUS_META.late.color }]}>{lateCount} quá giờ</Text>
              </View>
            )}
            {upcomingCount > 0 && (
              <View style={[styles.statChip, { backgroundColor: STATUS_META.upcoming.bg }]}>
                <Text style={[styles.statText, { color: STATUS_META.upcoming.color }]}>{upcomingCount} sắp tới</Text>
              </View>
            )}
          </View>
        </>
      ) : (
        <Text style={styles.emptyText}>Hôm nay cả nhà chưa có lịch nhắc nào.</Text>
      )}

      {summaries.map((s) => {
        const memberRate = s.slots.length > 0 ? Math.round((s.done / s.slots.length) * 100) : null;
        const avatar = avatarFor?.(s.member);
        const name = labelFor ? labelFor(s.member) : s.member.display_name;
        const isOpen = openMemberId === s.member.member_id;
        return (
          <View key={s.member.member_id}>
            <TouchableOpacity
              style={[styles.memberRow, isOpen && styles.memberRowOpen]}
              activeOpacity={0.7}
              onPress={() => setOpenMemberId(isOpen ? null : s.member.member_id)}
              disabled={s.slots.length === 0}
            >
              <View style={styles.avatar}>
                {avatar ? (
                  <Image source={{ uri: avatar }} style={styles.avatarImg} />
                ) : (
                  <Text style={styles.avatarText}>{(s.member.display_name || '?').trim().charAt(0).toUpperCase()}</Text>
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.memberName} numberOfLines={1}>{name}</Text>
                <Text style={styles.memberSub} numberOfLines={1}>
                  {s.slots.length === 0
                    ? 'Không có lịch nhắc hôm nay'
                    : s.next
                      ? <>{s.done}/{s.slots.length} đã xong · <AppIcon name="alarm" /> {s.next.time} {withIcons(s.next.title)}</>
                      : `${s.done}/${s.slots.length} đã xong · đã xử lý hết`}
                </Text>
              </View>
              <View style={styles.barWrap}>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: `${memberRate ?? 0}%`, backgroundColor: rateColor(memberRate) }]} />
                </View>
                <Text style={[styles.barRate, { color: rateColor(memberRate) }]}>{memberRate === null ? '—' : `${memberRate}%`}</Text>
              </View>
              {s.slots.length > 0 && <Text style={styles.chevron}>{isOpen ? '▴' : '▾'}</Text>}
            </TouchableOpacity>

            {isOpen && s.slots.length > 0 && (
              <View style={styles.slotList}>
                {s.slots.map((slot) => {
                  const meta = STATUS_META[slot.status];
                  return (
                    <View key={slot.key} style={styles.slotRow}>
                      <View style={[styles.slotDot, { backgroundColor: slot.color }]} />
                      <Text style={styles.slotTime}>{slot.time}</Text>
                      <Text style={styles.slotTitle} numberOfLines={1}>{withIcons(slot.title)}</Text>
                      <View style={[styles.slotChip, { backgroundColor: meta.bg }]}>
                        <Text style={[styles.slotChipText, { color: meta.color }]}>{meta.label}</Text>
                      </View>
                    </View>
                  );
                })}
                {onOpenMember && (
                  <TouchableOpacity onPress={() => onOpenMember(s.member.member_id)} style={styles.openLinkBtn}>
                    <Text style={styles.openLink}>Mở lịch nhắc của {name} ›</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>
        );
      })}

      {total > 0 && !openMemberId && <Text style={styles.hintText}>Chạm vào một thành viên để xem chi tiết</Text>}
    </View>
  );
};

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E2E8F0', padding: 14, marginBottom: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#E0F2F1', alignItems: 'center', justifyContent: 'center' },
  title: { fontWeight: '800', color: '#0F172A' },
  headerSub: { fontSize: 12, color: '#64748B', marginTop: 1 },
  headerCount: { alignItems: 'flex-end' },
  headerCountNum: { fontSize: 20, fontWeight: '800' },
  headerCountTotal: { fontSize: 14, fontWeight: '700', color: '#94A3B8' },
  headerCountLabel: { fontSize: 11, color: '#64748B' },
  progressTrack: { height: 6, backgroundColor: '#F1F5F9', borderRadius: 3, overflow: 'hidden', marginTop: 12 },
  progressFill: { height: '100%', borderRadius: 3 },
  statRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8, marginBottom: 6 },
  statChip: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  statText: { fontSize: 11.5, fontWeight: '700' },
  emptyText: { fontSize: 12.5, color: '#64748B', marginTop: 10, marginBottom: 4 },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  memberRowOpen: { backgroundColor: '#F8FAFC', borderRadius: 10, paddingHorizontal: 6, marginHorizontal: -6 },
  chevron: { fontSize: 14, color: '#94A3B8', width: 14, textAlign: 'center' },
  openLinkBtn: { alignSelf: 'flex-start', marginTop: 4 },
  openLink: { fontSize: 12, fontWeight: '700', color: '#129477' },
  hintText: { fontSize: 11.5, color: '#94A3B8', marginTop: 6, textAlign: 'center' },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#E0F2F1',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: { width: 32, height: 32, borderRadius: 16 },
  avatarText: { fontSize: 13, fontWeight: '800', color: '#0F766E' },
  memberName: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  memberSub: { fontSize: 11.5, color: '#64748B', marginTop: 1 },
  barWrap: { width: 80, alignItems: 'flex-end', marginLeft: 4 },
  barTrack: { width: '100%', height: 8, backgroundColor: '#F1F5F9', borderRadius: 4, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 4 },
  barRate: { fontSize: 12, fontWeight: '800', marginTop: 3 },
  slotList: { marginLeft: 42, marginBottom: 6, gap: 4 },
  slotRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3 },
  slotDot: { width: 8, height: 8, borderRadius: 4 },
  slotTime: { fontSize: 12, fontWeight: '700', color: '#334155', width: 40 },
  slotTitle: { flex: 1, fontSize: 12, color: '#0F172A' },
  slotChip: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  slotChipText: { fontSize: 10.5, fontWeight: '700' },
});
