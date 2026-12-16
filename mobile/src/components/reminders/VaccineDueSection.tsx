import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { VaccineScheduleItem } from '../../types';
import { REMINDER_COLORS } from '../../utils/reminderColors';
import { navigate } from '../../navigation/navigationRef';
import { AppIcon } from '../common/AppIcon';

/** Ngày dạng YYYY-MM-DD theo giờ máy. */
const dateKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const formatDate = (key: string) => {
  const [y, m, d] = key.split('-');
  return `${d}/${m}/${y}`;
};

const daysBetween = (fromKey: string, toKey: string) =>
  Math.round((new Date(`${toKey}T12:00:00`).getTime() - new Date(`${fromKey}T12:00:00`).getTime()) / 86400000);

/** Mũi tiêm chưa tiêm, chưa bỏ qua và đã có ngày hẹn. */
export const pendingVaccineDoses = (vaccines: VaccineScheduleItem[]) =>
  vaccines.filter((v) => v.scheduledDate && v.status !== 'completed' && v.status !== 'skipped');

/** Các ngày (YYYY-MM-DD) có mũi tiêm hẹn, dùng để chấm màu trên dải tuần. */
export const vaccineDateKeys = (vaccines: VaccineScheduleItem[]) =>
  new Set(pendingVaccineDoses(vaccines).map((v) => String(v.scheduledDate).slice(0, 10)));

type DueKind = 'overdue' | 'today' | 'soon' | 'scheduled';
type DueItem = { dose: VaccineScheduleItem; date: string; kind: DueKind; days: number };

/**
 * Mũi tiêm cần nhắc ở ngày đang xem:
 *  - mũi hẹn đúng ngày đó;
 *  - nếu đang xem hôm nay: thêm mũi quá hạn và mũi sắp đến hạn trong số ngày báo trước (advanceAlertDays, mặc định 7)
 *    — cùng quy tắc với thông báo nhắc tiêm trên điện thoại.
 */
export const getVaccineDueItems = (vaccines: VaccineScheduleItem[], selectedDate: Date): DueItem[] => {
  const today = dateKey(new Date());
  const selected = dateKey(selectedDate);
  const items: DueItem[] = [];
  pendingVaccineDoses(vaccines).forEach((dose) => {
    const date = String(dose.scheduledDate).slice(0, 10);
    const days = daysBetween(today, date);
    if (date === selected) {
      items.push({ dose, date, days, kind: days < 0 ? 'overdue' : days === 0 ? 'today' : 'scheduled' });
    } else if (selected === today && days < 0 && days >= -365) {
      // Mũi quá hạn hơn 1 năm (VD mũi sơ sinh của người lớn chưa từng ghi nhận) không còn là việc cần nhắc gấp,
      // giống cách Sổ tiêm chủng hiển thị "Chưa ghi nhận".
      items.push({ dose, date, days, kind: 'overdue' });
    } else if (selected === today && days > 0 && days <= (dose.advanceAlertDays ?? 7)) {
      items.push({ dose, date, days, kind: 'soon' });
    }
  });
  const order: Record<DueKind, number> = { overdue: 0, today: 1, soon: 2, scheduled: 3 };
  return items.sort((a, b) => order[a.kind] - order[b.kind] || a.date.localeCompare(b.date));
};

const BADGE: Record<DueKind, { text: (days: number) => string; color: string; bg: string }> = {
  overdue: { text: (d) => `Quá hạn ${-d} ngày`, color: '#B91C1C', bg: '#FEE2E2' },
  today: { text: () => 'Hôm nay', color: '#B45309', bg: '#FEF3C7' },
  soon: { text: (d) => `Còn ${d} ngày`, color: '#1D4ED8', bg: '#DBEAFE' },
  scheduled: { text: () => 'Theo lịch hẹn', color: '#475569', bg: '#F1F5F9' },
};

type Props = {
  vaccines: VaccineScheduleItem[];
  selectedDate: Date;
  sectionStyle?: object;
};

/** Mục "Lịch tiêm chủng" trong trang Lịch nhắc, lấy từ Sổ tiêm chủng của thành viên đang chọn. */
export const VaccineDueSection: React.FC<Props> = ({ vaccines, selectedDate, sectionStyle }) => {
  const items = getVaccineDueItems(vaccines, selectedDate);
  const isToday = dateKey(selectedDate) === dateKey(new Date());
  return (
    <View style={sectionStyle}>
      <View style={styles.titleRow}>
        <Text style={styles.title}>Lịch tiêm chủng</Text>
        <TouchableOpacity onPress={() => navigate('VaccineSchedule')} activeOpacity={0.7}>
          <Text style={styles.link}>Sổ tiêm chủng ›</Text>
        </TouchableOpacity>
      </View>
      {items.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>
            {isToday ? 'Không có mũi tiêm nào quá hạn hoặc sắp đến hạn.' : `Không có mũi tiêm nào hẹn ngày ${formatDate(dateKey(selectedDate))}.`}
          </Text>
        </View>
      ) : (
        items.map(({ dose, date, kind, days }) => {
          const badge = BADGE[kind];
          return (
            <TouchableOpacity
              key={dose.id}
              style={styles.card}
              activeOpacity={0.8}
              onPress={() => navigate('VaccineSchedule')}
              accessibilityLabel={`Mũi tiêm ${dose.diseasePrevented || dose.vaccineName}, ${badge.text(days)}`}
            >
              <View style={[styles.iconWrap, { backgroundColor: `${REMINDER_COLORS.vaccine}22` }]}>
                <AppIcon name="needle" size={20} color={REMINDER_COLORS.vaccine} />
              </View>
              <View style={styles.body}>
                <Text style={styles.name} numberOfLines={2}>
                  Tiêm {dose.diseasePrevented || dose.vaccineName}
                </Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {dose.doseName || `Mũi ${dose.doseOrder}`} · {dose.vaccineName} · hẹn {formatDate(date)}
                </Text>
              </View>
              <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                <Text style={[styles.badgeText, { color: badge.color }]}>{badge.text(days)}</Text>
              </View>
            </TouchableOpacity>
          );
        })
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  title: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  link: { fontSize: 13, fontWeight: '700', color: '#129477' },
  empty: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  emptyText: { fontSize: 14, color: '#94A3B8', textAlign: 'center' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    borderLeftWidth: 4,
    borderLeftColor: REMINDER_COLORS.vaccine,
  },
  iconWrap: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  body: { flex: 1, marginRight: 8 },
  name: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  meta: { fontSize: 12, color: '#64748B', marginTop: 2 },
  badge: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4 },
  badgeText: { fontSize: 11, fontWeight: '700' },
});
