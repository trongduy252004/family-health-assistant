import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { Linking, Platform } from 'react-native';
import { navigate } from '../navigation/navigationRef';
import { useFamily } from './FamilyContext';
import { useAuth } from './AuthContext';
import { remindersService } from '../api/reminders.service';
import { recordsService } from '../api/records.service';
import { vitalsService } from '../api/vitals.service';
import { treatmentService } from '../api/treatment.service';
import { vaccineService } from '../api/vaccine.service';
import { emergencyService } from '../api/emergency.service';
import { storage } from '../api/client';
import { Reminder, MedicalRecord, VitalSign } from '../types';
import { formatDateVN, formatDateTimeVN, formatSmartRelativeTimeVN, getReminderDateRange, isReminderActiveOnDate } from '../utils/datetime';
import {
  sendReminderSystemNotification,
  requestLocalNotificationPermission,
  subscribeNotificationClick,
  syncMemberRemindersToSystem,
  syncVaccineReminders,
  syncFollowUpReminders,
} from '../utils/notifications';

const READ_IDS_KEY = 'notification_read_ids';
const COMPLETED_IDS_KEY = 'notification_completed_ids';

/** Khoá ngày YYYY-MM-DD theo giờ máy */
const localDateKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * Mã thông báo của một khung giờ lịch nhắc. Có kèm NGÀY, để khi xác nhận hôm nay
 * thì ngày mai thông báo vẫn hiện lại (trước đây mã không có ngày nên ẩn vĩnh viễn).
 */
export const reminderNotifId = (reminderId: string, dateKey: string, hhmm: string): string =>
  `rem_${reminderId}_${dateKey}_${hhmm}`;

/** Nhật ký xác nhận (đã uống / bỏ qua) có đúng ngày và đúng giờ HH:mm của khung nhắc không */
const logMatchesSlot = (log: any, dateKey: string, hhmm: string): boolean => {
  if (log?.status !== 'completed' && log?.status !== 'skipped') return false;
  const raw = log.scheduledTime;
  if (!raw) return false;
  const d = new Date(raw);
  if (isNaN(d.getTime())) return false;
  const logHHmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return localDateKey(d) === dateKey && logHHmm === hhmm;
};

/** Bỏ các mã đã xác nhận cũ: mã lịch nhắc không có ngày (bản cũ) hoặc của ngày đã qua */
const pruneCompletedIds = (ids: string[]): string[] => {
  const today = localDateKey(new Date());
  return ids.filter((id) => {
    if (!id.startsWith('rem_')) return true;
    const m = id.match(/_(\d{4}-\d{2}-\d{2})_/);
    return Boolean(m) && m![1] >= today;
  });
};

export type NotificationCategory = 'all' | 'reminders' | 'medical' | 'group';

export interface AppNotification {
  id: string;
  type: 'reminder_due' | 'medical_exam' | 'new_member' | 'group_info' | 'vitals_warning' | 'treatment_roadmap' | 'vaccine_schedule' | 'sos_emergency';
  category: 'reminders' | 'medical' | 'group';
  title: string;
  description: string;
  timeLabel: string;
  icon: string;
  memberName?: string;
  isRead: boolean;
  rawDate?: Date;
  data?: any;
}

interface NotificationContextType {
  notifications: AppNotification[];
  unreadCount: number;
  loading: boolean;
  showModal: boolean;
  activeCategory: NotificationCategory;
  setActiveCategory: (cat: NotificationCategory) => void;
  openModal: () => void;
  closeModal: () => void;
  refreshNotifications: () => Promise<void>;
  addAppNotification: (notif: AppNotification) => void;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  completeReminderNotif: (notifId: string, reminderId: string, scheduledTime: string, status?: 'completed' | 'skipped') => Promise<void>;
  dismissNotification: (id: string) => void;
  /** Hiện lại thông báo của một khung giờ sau khi người dùng hoàn tác xác nhận */
  restoreReminderNotif: (reminderId: string, dateKey: string, hhmm: string) => void;
  activeAlarm: any | null;
  triggerAlarm: (data: any) => void;
  closeAlarm: () => void;
  checkInAlarm: (data: any, status?: 'completed' | 'skipped') => Promise<void>;
  skipAlarm: (data: any) => Promise<void>;
  snoozeAlarm: (data: any) => void;
  /** Tăng mỗi khi một lịch nhắc được xác nhận từ thông báo/báo thức, để các màn hình tải lại */
  reminderActionVersion: number;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const { activeMember, families, selfMember } = useFamily();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [reminderActionVersion, setReminderActionVersion] = useState(0);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [completedNotifIds, setCompletedNotifIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [activeCategory, setActiveCategory] = useState<NotificationCategory>('all');
  const [activeAlarm, setActiveAlarm] = useState<any | null>(null);
  const [memberReminders, setMemberReminders] = useState<Reminder[]>([]);
  const alarmedKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const loadStoredNotificationState = async () => {
      try {
        const storedRead = await storage.getItem(READ_IDS_KEY);
        if (storedRead) {
          const parsed = JSON.parse(storedRead);
          if (Array.isArray(parsed)) setReadIds(parsed);
        }
        const storedCompleted = await storage.getItem(COMPLETED_IDS_KEY);
        if (storedCompleted) {
          const parsed = JSON.parse(storedCompleted);
          if (Array.isArray(parsed)) {
            const pruned = pruneCompletedIds(parsed);
            setCompletedNotifIds(pruned);
            if (pruned.length !== parsed.length) storage.setItem(COMPLETED_IDS_KEY, JSON.stringify(pruned));
          }
        }
      } catch (e) {
        console.warn('Lỗi đọc trạng thái thông báo từ bộ nhớ:', e);
      }
    };
    loadStoredNotificationState();
    requestLocalNotificationPermission();
  }, []);

  // Lắng nghe khi người dùng bấm vào thông báo hệ thống trên màn hình chính
  useEffect(() => {
    const unsubscribe = subscribeNotificationClick((data: any) => {
      if (data?.mapUrl) {
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          window.open(data.mapUrl, '_blank');
        } else {
          Linking.openURL(data.mapUrl).catch(() => {});
        }
      }
      if (data?.kind === 'vaccine-reminder' || data?.vaccineId) {
        navigate('VaccineSchedule');
      }
      if (data?.reminderId) {
        const found = memberReminders.find((r) => r.id === data.reminderId);
        if (found) {
          const isMed = found.reminderType === 'medication';
          const targetFam = families?.find((f) => f.id === (found as any).familyMemberId);
          setActiveAlarm({
            id: reminderNotifId(found.id, localDateKey(new Date()), String(data.scheduledTime || found.reminderTimes?.[0] || '08:00').substring(0, 5)),
            reminderId: found.id,
            title: found.title,
            time: data.scheduledTime || found.reminderTimes?.[0] || '08:00',
            type: found.reminderType || 'medication',
            dosage: found.notes || (isMed ? 'Đã đến giờ uống thuốc theo đơn' : 'Đã đến giờ thực hiện'),
            memberName: targetFam?.displayName || activeMember?.displayName || 'Thành viên',
          });
        }
      }
    });
    return () => {
      unsubscribe();
    };
  }, [memberReminders, activeMember, families]);

  const refreshNotifications = useCallback(async () => {
    // Thu thập danh sách các thành viên cần nhận thông báo cho tài khoản đang đăng nhập:
    // 1. Chính bản thân tài khoản đang đăng nhập (selfMember)
    // 2. Các thành viên phụ thuộc mà tài khoản đang đăng nhập chịu trách nhiệm quản lý / chăm sóc (managedBy hoặc managerIds)
    // (KHÔNG lấy thông báo của các thành viên khác khi người dùng chỉ đang bấm xem hồ sơ của họ)
    const targets: { memberId: string; displayName: string; isDependent: boolean; isSelf: boolean }[] = [];
    const addedIds = new Set<string>();

    const myUserId = user?.id ? String(user.id).toLowerCase() : '';
    const myMemberId = selfMember?.id ? String(selfMember.id).toLowerCase() : '';

    // 1. Thêm chính bản thân người dùng đang đăng nhập
    if (selfMember?.id) {
      targets.push({
        memberId: selfMember.id,
        displayName: selfMember.displayName || user?.fullName || 'Bạn',
        isDependent: false,
        isSelf: true,
      });
      addedIds.add(selfMember.id);
    } else if (
      activeMember?.id &&
      (!activeMember.familyId ||
        (myUserId && activeMember.userId && String(activeMember.userId).toLowerCase() === myUserId))
    ) {
      targets.push({
        memberId: activeMember.id,
        displayName: activeMember.displayName || user?.fullName || 'Bạn',
        isDependent: false,
        isSelf: true,
      });
      addedIds.add(activeMember.id);
    }

    // 2. Thêm các thành viên phụ thuộc mà tài khoản đang đăng nhập trực tiếp chịu trách nhiệm quản lý
    if (families && families.length > 0) {
      families.forEach((fam) => {
        if (!fam.isDependent) return;
        const managedBy = String(fam.managedBy || '').toLowerCase();
        const mgrIds: string[] = (fam.managerIds || []).map((id: any) =>
          String(id).toLowerCase()
        );
        const isManager =
          (myUserId && managedBy === myUserId) ||
          (myMemberId && managedBy === myMemberId) ||
          (myUserId && mgrIds.includes(myUserId)) ||
          (myMemberId && mgrIds.includes(myMemberId));

        if (isManager && !addedIds.has(fam.id)) {
          targets.push({
            memberId: fam.id,
            displayName: fam.displayName || 'Người phụ thuộc',
            isDependent: true,
            isSelf: false,
          });
          addedIds.add(fam.id);
        }
      });
    }

    if (targets.length === 0) {
      setNotifications([]);
      return;
    }

    setLoading(true);
    const aggregated: AppNotification[] = [];
    const allReminders: Reminder[] = [];
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const nowHHmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const tomorrowStr = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
    const tomorrowDisplay = `${String(tomorrow.getDate()).padStart(2, '0')}/${String(tomorrow.getMonth() + 1).padStart(2, '0')}`;

    const normalizeDateStr = (rawDate?: string): string => {
      if (!rawDate) return todayStr;
      if (rawDate.includes('/')) {
        const parts = rawDate.split('/');
        if (parts.length === 3) {
          return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }
      }
      return rawDate.substring(0, 10);
    };

    const cleanTimeLabel = (rawTime?: string): string => {
      if (!rawTime) return '';
      const s = String(rawTime).trim();
      if (s.includes('T')) {
        const d = new Date(s);
        if (!isNaN(d.getTime())) {
          const hh = String(d.getHours()).padStart(2, '0');
          const mm = String(d.getMinutes()).padStart(2, '0');
          return `${hh}:${mm}`;
        }
      }
      const stripped = s.replace(/z$/i, '').trim();
      const m = stripped.match(/^(\d{1,2}):(\d{2})/);
      if (m) {
        return `${m[1].padStart(2, '0')}:${m[2]}`;
      }
      return stripped.substring(0, 5);
    };

    for (const target of targets) {
      const namePrefix = target.isSelf ? '' : `[${target.displayName}] `;
      const targetMemberName = target.displayName;

      try {
        // 1. Lịch nhắc: Phân loại thời gian thông báo theo loại lịch
        const reminderList = await remindersService.getMemberReminders(target.memberId);
        allReminders.push(...reminderList);
        // Người chăm sóc cũng được đặt thông báo hệ thống cho lịch của người phụ thuộc mình phụ trách
        syncMemberRemindersToSystem(reminderList, targetMemberName, target.isSelf);

        reminderList.forEach((rem: Reminder) => {
          if (rem.isActive === false) return;

          const { startDate } = getReminderDateRange(rem);
          const isTodayActive = isReminderActiveOnDate(rem, now);

          const times = rem.reminderTimes || [];
          const remYMD = startDate
            ? `${startDate.getFullYear()}-${String(startDate.getMonth() + 1).padStart(2, '0')}-${String(startDate.getDate()).padStart(2, '0')}`
            : normalizeDateStr(rem.startDate || (rem as any).startDate);
          const isMedOrVital = rem.reminderType === 'medication' || rem.reminderType === 'vital_check';

          times.forEach((timeStr: string) => {
            const shortTime = cleanTimeLabel(timeStr);
            if (!shortTime) return;
            const notifId = reminderNotifId(rem.id, todayStr, shortTime);
            // Lịch khám ngày mai: mã theo ngày mai, để xác nhận hôm nay không làm mất thông báo báo trước
            const preNotifId = `${reminderNotifId(rem.id, tomorrowStr, shortTime)}_pre`;

            // Nếu đã xác nhận hoàn thành/bỏ qua từ thông báo -> Bỏ thông báo
            if (completedNotifIds.includes(notifId)) return;

            // Đã ghi nhận hoàn thành/bỏ qua đúng ngày, đúng giờ ở máy chủ chưa (so khớp chính xác HH:mm,
            // không gộp theo giờ: uống 08:00 xong không được làm mất khung 08:30)
            const isDoneToday = (rem.recentLogs || []).some((log) => logMatchesSlot(log, todayStr, shortTime));

            // Nếu ĐÃ xác nhận hoàn tất -> BỎ THÔNG BÁO NÀY
            if (isDoneToday) return;

            if (isMedOrVital) {
              // Lịch uống thuốc & đo chỉ số: Gửi thông báo vào ĐÚNG KHUNG GIỜ đã thiết lập trong ngày
              if (!isTodayActive) return;

              if (shortTime <= nowHHmm) {
                const isMed = rem.reminderType === 'medication';
                aggregated.push({
                  id: notifId,
                  type: 'reminder_due',
                  category: 'reminders',
                  title: `${namePrefix}${isMed ? 'Lịch uống thuốc' : 'Lịch đo sinh hiệu'}: ${rem.title}`,
                  description: `Khung giờ ${shortTime} - ${rem.notes || 'Vui lòng xác nhận sau khi thực hiện'}`,
                  timeLabel: `Hôm nay ${shortTime}`,
                  icon: isMed ? '💊' : '📊',
                  memberName: targetMemberName,
                  isRead: readIds.includes(notifId),
                  data: { reminderId: rem.id, scheduledTime: shortTime },
                });
              }
            } else {
              // Lịch tái khám, khám bệnh, tiêm chủng, mua thuốc... -> Thông báo BÁO TRƯỚC 1 NGÀY & thông báo HÔM NAY
              const isVaccine = rem.reminderType === 'vaccination';
              const isAppt = rem.reminderType === 'appointment' || rem.reminderType === 'checkup';
              const isBuyMed = rem.reminderType === 'buy_medicine';
              const iconStr = isVaccine ? '💉' : isAppt ? '🏥' : isBuyMed ? '🛒' : '📌';
              const typeLabel = isVaccine ? 'Lịch tiêm chủng' : isAppt ? 'Lịch khám bệnh' : isBuyMed ? 'Lịch mua thuốc' : 'Lịch nhắc';

              if (remYMD === tomorrowStr) {
                if (completedNotifIds.includes(preNotifId)) return;
                aggregated.push({
                  id: preNotifId,
                  type: 'reminder_due',
                  category: 'reminders',
                  title: `${namePrefix}[Nhắc trước 1 ngày] ${typeLabel}: ${rem.title}`,
                  description: isAppt
                    ? `Ngày mai (${tomorrowDisplay}) ${target.isSelf ? 'bạn' : targetMemberName} có lịch khám lúc ${shortTime}. ${rem.notes ? 'Ghi chú: ' + rem.notes : 'Nhớ mang sổ khám, đơn thuốc và kết quả xét nghiệm cũ.'}`
                    : `Sự kiện diễn ra vào NGÀY MAI (${tomorrowDisplay}) lúc ${shortTime}. ${rem.notes ? 'Ghi chú: ' + rem.notes : 'Vui lòng chuẩn bị trước.'}`,
                  timeLabel: `Ngày mai ${shortTime}`,
                  icon: iconStr,
                  memberName: targetMemberName,
                  isRead: readIds.includes(preNotifId),
                  rawDate: tomorrow,
                  data: { reminderId: rem.id, scheduledTime: shortTime },
                });
              } else if (isTodayActive && (remYMD === todayStr || rem.frequencyType === 'daily' || rem.frequencyType === 'none')) {
                if (isAppt && shortTime > nowHHmm) {
                  // Lịch khám hôm nay nhưng chưa tới giờ: vẫn báo ngay từ đầu ngày để người dùng chuẩn bị
                  const dueDateTime = new Date();
                  const [hh, mm] = shortTime.split(':').map(Number);
                  dueDateTime.setHours(hh || 8, mm || 0, 0, 0);
                  aggregated.push({
                    id: `${notifId}_today`,
                    type: 'reminder_due',
                    category: 'reminders',
                    title: `${namePrefix}[Hôm nay] Lịch khám bệnh lúc ${shortTime}: ${rem.title}`,
                    description: `Hôm nay ${target.isSelf ? 'bạn' : targetMemberName} có lịch khám lúc ${shortTime}. ${rem.notes ? 'Ghi chú: ' + rem.notes : 'Hãy chuẩn bị và đến đúng giờ.'}`,
                    timeLabel: `Hôm nay ${shortTime}`,
                    icon: iconStr,
                    memberName: targetMemberName,
                    isRead: readIds.includes(`${notifId}_today`),
                    rawDate: dueDateTime,
                    data: { reminderId: rem.id, scheduledTime: shortTime },
                  });
                } else if (shortTime <= nowHHmm) {
                  const dueDateTime = new Date();
                  const [hh, mm] = shortTime.split(':').map(Number);
                  dueDateTime.setHours(hh || 8, mm || 0, 0, 0);

                  aggregated.push({
                    id: notifId,
                    type: 'reminder_due',
                    category: 'reminders',
                    title: isAppt ? `${namePrefix}Đã đến giờ khám (${shortTime}): ${rem.title}` : `${namePrefix}${typeLabel} hôm nay: ${rem.title}`,
                    description: `Khung giờ ${shortTime} - ${rem.notes || 'Vui lòng xác nhận sau khi thực hiện'}`,
                    timeLabel: formatSmartRelativeTimeVN(dueDateTime),
                    icon: iconStr,
                    memberName: targetMemberName,
                    isRead: readIds.includes(notifId),
                    rawDate: dueDateTime,
                    data: { reminderId: rem.id, scheduledTime: shortTime },
                  });
                }
              }
            }
          });
        });
      } catch (e) {
        console.warn('Lỗi tải thông báo lịch nhắc:', e);
      }

      try {
        // 2. Lịch khám y tế
        const recordList = await recordsService.getMemberRecords(target.memberId);
        syncFollowUpReminders(recordList as any, targetMemberName, target.memberId).catch(() => {});
        // Lịch tái khám trong bệnh án: báo trước 1 ngày và báo trong ngày hẹn
        recordList.forEach((rec: MedicalRecord) => {
          const fu = String(rec.followUpDate || (rec as any).followUpDate || '').slice(0, 10);
          if (fu !== tomorrowStr && fu !== todayStr) return;
          const isTomorrow = fu === tomorrowStr;
          const notifId = `fu_${isTomorrow ? 'tomorrow' : 'today'}_${rec.id}`;
          if (completedNotifIds.includes(notifId)) return;
          const facility = rec.medicalFacility || '';
          const who = target.isSelf ? 'bạn' : targetMemberName;
          aggregated.push({
            id: notifId,
            type: 'medical_exam',
            category: 'medical',
            title: `${namePrefix}${isTomorrow ? '[Nhắc trước 1 ngày] Ngày mai có lịch tái khám' : '[Hôm nay] Đến hẹn tái khám'}`,
            description: isTomorrow
              ? `Ngày mai (${tomorrowDisplay}) ${who} có lịch tái khám${facility ? ` tại ${facility}` : ''}. Nhớ mang sổ khám, đơn thuốc và kết quả cũ.`
              : `Hôm nay ${who} đến hẹn tái khám${facility ? ` tại ${facility}` : ''}.`,
            timeLabel: isTomorrow ? 'Ngày mai' : 'Hôm nay',
            icon: '🩺',
            memberName: targetMemberName,
            isRead: readIds.includes(notifId),
            rawDate: isTomorrow ? tomorrow : new Date(),
            data: { recordId: rec.id },
          });
        });
        recordList.forEach((rec: MedicalRecord) => {
          const examDate = rec.examinationDate || '';
          if (examDate.startsWith(todayStr) || examDate === todayStr) {
            const notifId = `rec_${rec.id}`;
            if (completedNotifIds.includes(notifId)) return;

            const recDate = new Date(examDate || new Date());
            aggregated.push({
              id: notifId,
              type: 'medical_exam',
              category: 'medical',
              title: `${namePrefix}Lịch khám y tế hôm nay`,
              description: `${rec.medicalFacility} - Lý do: ${rec.reasonForVisit}`,
              timeLabel: formatSmartRelativeTimeVN(recDate),
              icon: '🩺',
              memberName: targetMemberName,
              isRead: readIds.includes(notifId),
              rawDate: recDate,
              data: { recordId: rec.id },
            });
          }
        });
      } catch (e) {
        console.warn('Lỗi tải thông báo bệnh án:', e);
      }

      try {
        // 3. Cảnh báo sinh hiệu bất thường trong ngày (24 giờ qua)
        const vitalList = await vitalsService.getMemberVitalSigns(target.memberId);
        const warningVitals = vitalList.filter((v: VitalSign) => {
          const level = v.warningLevel;
          if (level !== 'warning' && level !== 'danger') return false;
          const vitDate = new Date(v.measuredAt || 0);
          if (isNaN(vitDate.getTime())) return false;
          return now.getTime() - vitDate.getTime() <= 24 * 60 * 60 * 1000 && now.getTime() - vitDate.getTime() >= 0;
        });

        warningVitals.slice(0, 3).forEach((v: VitalSign) => {
          const notifId = `vit_${v.id}`;
          if (completedNotifIds.includes(notifId)) return;

          const isDanger = (v.warningLevel) === 'danger';
          const vitDate = new Date(v.measuredAt || new Date());
          aggregated.push({
            id: notifId,
            type: 'vitals_warning',
            category: 'group',
            title: `${namePrefix}${isDanger ? 'Cảnh báo sinh hiệu nguy hiểm' : 'Cảnh báo sinh hiệu bất thường'}`,
            description: `Chỉ số đo lúc ${formatDateTimeVN(vitDate)} cần được theo dõi sát sao.`,
            timeLabel: formatSmartRelativeTimeVN(vitDate),
            icon: isDanger ? '🚨' : '⚠️',
            memberName: targetMemberName,
            isRead: readIds.includes(notifId),
            rawDate: vitDate,
            data: { vitalId: v.id },
          });
        });
      } catch (e) {
        console.warn('Lỗi tải thông báo sinh hiệu:', e);
      }

      try {
        // 4. Lộ trình điều trị thuốc (Treatment Roadmaps)
        const roadmaps = await treatmentService.getMemberRoadmaps(target.memberId);
        for (const rm of roadmaps) {
          if (rm.startDate === todayStr) {
            const notifId = `rm_start_${rm.id}`;
            if (!completedNotifIds.includes(notifId)) {
              aggregated.push({
                id: notifId,
                type: 'treatment_roadmap',
                category: 'reminders',
                title: `${namePrefix}🎉 [Bắt đầu đợt điều trị] ${rm.title}`,
                description: `Hôm nay là ngày bắt đầu phác đồ điều trị (${formatDateVN(rm.startDate)} - ${formatDateVN(rm.endDate)}). Vui lòng uống thuốc đúng liều và giờ quy định!`,
                timeLabel: 'Hôm nay',
                icon: '🚀',
                memberName: targetMemberName,
                isRead: readIds.includes(notifId),
                rawDate: new Date(),
                data: { roadmapId: rm.id },
              });
            }
          }

          if (rm.endDate === todayStr) {
            const notifId = `rm_end_${rm.id}`;
            if (!completedNotifIds.includes(notifId)) {
              aggregated.push({
                id: notifId,
                type: 'treatment_roadmap',
                category: 'reminders',
                title: `${namePrefix}🏁 [Hoàn thành lộ trình] ${rm.title}`,
                description: `Đợt điều trị đã hoàn tất theo kế hoạch. Hãy kiểm tra lại sức khỏe và tái khám theo chỉ định bác sĩ.`,
                timeLabel: 'Hôm nay',
                icon: '🏆',
                memberName: targetMemberName,
                isRead: readIds.includes(notifId),
                rawDate: new Date(),
                data: { roadmapId: rm.id },
              });
            }
          }

          if (rm.cycleStatus) {
            const cs = rm.cycleStatus;
            if (cs.phase === 'on' && cs.currentDayInCycle === 1) {
              const notifId = `rm_cycle_on_${rm.id}_${todayStr}`;
              if (!completedNotifIds.includes(notifId)) {
                aggregated.push({
                  id: notifId,
                  type: 'treatment_roadmap',
                  category: 'reminders',
                  title: `${namePrefix}🔄 [Kích hoạt chu kỳ mới] ${rm.title}`,
                  description: `Bắt đầu chu kỳ uống thuốc mới: Uống liên tục ${rm.cycleDaysOn || 7} ngày trước đợt nghỉ tiếp theo.`,
                  timeLabel: 'Hôm nay',
                  icon: '💊',
                  memberName: targetMemberName,
                  isRead: readIds.includes(notifId),
                  rawDate: new Date(),
                  data: { roadmapId: rm.id },
                });
              }
            }
          }
        }
      } catch (e) {
        console.warn('Lỗi tải thông báo lộ trình điều trị:', e);
      }

      try {
        // 5. Sổ tiêm chủng (Vaccine Schedules)
        const res = await vaccineService.getMemberSchedule(target.memberId);
        const vaccines = res.vaccines || [];
        syncVaccineReminders(vaccines as any, targetMemberName, target.memberId).catch(() => {});

        // Lấy thời điểm tạo tài khoản / tham gia nhóm gia đình / tạo hồ sơ tiêm chủng
        const famMember = families?.find((f) => f.id === target.memberId);
        const memberCreationDateStr =
          famMember?.joinedAt ||
          (famMember as any)?.createdAt ||
          (target.isSelf && ((user as any)?.createdAt));

        let creationThreshold: number | null = null;
        if (memberCreationDateStr) {
          const d = new Date(memberCreationDateStr);
          if (!isNaN(d.getTime())) {
            creationThreshold = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
          }
        }

        // Chỉ hiển thị thông báo quá hạn đối với những mũi tiêm tính từ độ tuổi lúc tạo tài khoản trở về sau
        // Các mũi tiêm khuyến nghị thuộc về quá khứ trước khi dùng ứng dụng sẽ không phát thông báo nhắc nhở
        const overdueList = vaccines
          .filter((v: any) => {
            if (v.status !== 'overdue' || !v.scheduledDate) return false;

            const schedTime = new Date(v.scheduledDate).getTime();
            if (isNaN(schedTime)) return false;

            if (creationThreshold && schedTime < creationThreshold) {
              return false;
            }

            if (!creationThreshold && v.createdAt) {
              const vCreated = new Date(v.createdAt);
              if (!isNaN(vCreated.getTime())) {
                const vCreatedThreshold = new Date(vCreated.getFullYear(), vCreated.getMonth(), vCreated.getDate()).getTime();
                if (schedTime < vCreatedThreshold) {
                  return false;
                }
              }
            }

            return true;
          })
          .slice(0, 3);

        for (const v of overdueList) {
          const notifId = `vac_overdue_${v.id}`;
          if (!completedNotifIds.includes(notifId)) {
            const dateDisplay = formatDateVN(v.scheduledDate);
            aggregated.push({
              id: notifId,
              type: 'vaccine_schedule',
              category: 'medical',
              title: `${namePrefix}🚨 [Quá hạn tiêm chủng] ${v.vaccineName}`,
              description: `Mũi tiêm ${v.doseName}${dateDisplay ? ` (Khuyến nghị: ${dateDisplay})` : ''} đã quá hạn. Vui lòng cho ${targetMemberName} đi tiêm bổ sung.`,
              timeLabel: dateDisplay ? `Quá hạn (${dateDisplay})` : 'Quá hạn',
              icon: '💉',
              memberName: targetMemberName,
              isRead: readIds.includes(notifId),
              rawDate: v.scheduledDate ? new Date(v.scheduledDate) : new Date(),
              data: { vaccineId: v.id },
            });
          }
        }

        for (const v of vaccines) {
          if (v.status === 'completed' || v.status === 'overdue' || !v.scheduledDate) continue;
          const vDateStr = String(v.scheduledDate).slice(0, 10);

          if (vDateStr === tomorrowStr) {
            const notifId = `vac_tomorrow_${v.id}`;
            if (!completedNotifIds.includes(notifId)) {
              aggregated.push({
                id: notifId,
                type: 'vaccine_schedule',
                category: 'medical',
                title: `${namePrefix}💉 [Nhắc trước 1 ngày] Ngày mai tiêm ${v.vaccineName}`,
                description: `Ngày mai (${tomorrowDisplay}) ${target.isSelf ? 'bạn' : targetMemberName} tiêm ${v.doseName}${v.diseasePrevented ? ` phòng ${v.diseasePrevented}` : ''}${v.administeredLocation ? ` tại ${v.administeredLocation}` : ''}. Chuẩn bị: sổ tiêm chủng, giấy tờ tuỳ thân, ăn uống đầy đủ; báo bác sĩ nếu đang sốt hoặc mệt.`,
                timeLabel: 'Ngày mai',
                icon: '🗓️',
                memberName: targetMemberName,
                isRead: readIds.includes(notifId),
                rawDate: tomorrow,
                data: { vaccineId: v.id },
              });
            }
          } else if (vDateStr === todayStr) {
            const notifId = `vac_today_${v.id}`;
            if (!completedNotifIds.includes(notifId)) {
              aggregated.push({
                id: notifId,
                type: 'vaccine_schedule',
                category: 'medical',
                title: `${namePrefix}💉 [Lịch tiêm hôm nay] ${v.vaccineName}`,
                description: `Hôm nay ${target.isSelf ? 'bạn' : targetMemberName} tiêm ${v.doseName}${v.diseasePrevented ? ` phòng ${v.diseasePrevented}` : ''}. Sau khi tiêm ở lại theo dõi 30 phút, rồi chạm vào đây để đánh dấu đã tiêm.`,
                timeLabel: 'Hôm nay',
                icon: '🏥',
                memberName: targetMemberName,
                isRead: readIds.includes(notifId),
                rawDate: new Date(),
                data: { vaccineId: v.id },
              });
            }
          } else {
            // Sắp đến lịch trong 2 đến 7 ngày tới: báo sớm để kịp sắp xếp
            const due = new Date(`${vDateStr}T00:00:00`);
            const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            const daysLeft = Math.round((due.getTime() - startToday.getTime()) / 86400000);
            if (daysLeft >= 2 && daysLeft <= 7) {
              const notifId = `vac_soon_${v.id}`;
              if (!completedNotifIds.includes(notifId)) {
                aggregated.push({
                  id: notifId,
                  type: 'vaccine_schedule',
                  category: 'medical',
                  title: `${namePrefix}💉 Còn ${daysLeft} ngày đến lịch tiêm ${v.vaccineName}`,
                  description: `${v.doseName}${v.diseasePrevented ? ` phòng ${v.diseasePrevented}` : ''} vào ngày ${formatDateVN(vDateStr)}. Hãy sắp xếp thời gian và đặt lịch ở điểm tiêm.`,
                  timeLabel: `Còn ${daysLeft} ngày`,
                  icon: '🗓️',
                  memberName: targetMemberName,
                  isRead: readIds.includes(notifId),
                  rawDate: due,
                  data: { vaccineId: v.id },
                });
              }
            }
          }
        }
      } catch (e) {
        console.warn('Lỗi tải thông báo tiêm chủng:', e);
      }
    }

    setMemberReminders(allReminders);

    try {
      // 6. Thông báo thành viên mới gia nhập nhóm gần đây
      if (families && families.length > 0) {
        const myJoinedAt = (selfMember as any)?.joinedAt || (selfMember as any)?.createdAt;
        const myJoinedDate = myJoinedAt ? new Date(myJoinedAt) : null;

        // 1. Thông báo cho chính người dùng khi tham gia nhóm gia đình thành công
        if (selfMember && selfMember.familyId && myJoinedDate && !isNaN(myJoinedDate.getTime())) {
          const myDiffMs = now.getTime() - myJoinedDate.getTime();
          // Hiển thị thông báo tham gia nhóm trong vòng 7 ngày
          if (myDiffMs >= 0 && myDiffMs <= 7 * 24 * 60 * 60 * 1000) {
            const myNotifId = `my_joined_${selfMember.familyId}_${selfMember.id}`;
            if (!completedNotifIds.includes(myNotifId)) {
              aggregated.push({
                id: myNotifId,
                type: 'group_info',
                category: 'group',
                // Trưởng nhóm là người tạo nhóm, không phải "tham gia"
                title:
                  selfMember.role === 'owner'
                    ? `🎉 Bạn đã tạo nhóm ${selfMember.familyName || 'gia đình'}`
                    : `🎉 Bạn đã tham gia nhóm ${selfMember.familyName || 'gia đình'}`,
                description:
                  selfMember.role === 'owner'
                    ? `Bạn đã tạo nhóm "${selfMember.familyName || 'Gia đình'}" và là Trưởng nhóm. Mời người thân vào nhóm bằng mã mời hoặc mã QR.`
                    : `Bạn đã tham gia thành công vào nhóm "${selfMember.familyName || 'Gia đình'}" với vai trò ${selfMember.relationship || 'Thành viên'}.`,
                timeLabel: formatSmartRelativeTimeVN(myJoinedDate),
                icon: '🎉',
                memberName: selfMember.displayName || 'Tôi',
                isRead: readIds.includes(myNotifId),
                rawDate: myJoinedDate,
                data: { familyId: selfMember.familyId },
              });
            }
          }
        }

        // 2. Thông báo khi có thành viên KHÁC mới tham gia nhóm
        families.forEach((mem) => {
          const joinedAt = (mem as any).joinedAt || (mem as any).createdAt;
          if (!joinedAt) return;
          const memDate = new Date(joinedAt);
          if (isNaN(memDate.getTime())) return;
          const diffMs = now.getTime() - memDate.getTime();
          if (diffMs > 7 * 24 * 60 * 60 * 1000 || diffMs < 0) return;
          // Bỏ qua chính bản thân mình
          if (mem.id === selfMember?.id || (mem.userId && mem.userId === user?.id)) return;

          // QUAN TRỌNG: Chỉ hiện thông báo "Thành viên mới gia nhập" nếu thành viên này gia nhập SAU KHI chính người dùng đã ở trong nhóm.
          // Tránh bị ngược: người mới vào lại thấy người cũ trong nhóm là "vừa tham gia nhóm của bạn".
          if (myJoinedDate && !isNaN(myJoinedDate.getTime()) && selfMember?.role !== 'owner') {
            if (memDate.getTime() < myJoinedDate.getTime() - 60000) {
              return;
            }
          }

          const notifId = `mem_joined_${mem.id}`;
          if (completedNotifIds.includes(notifId)) return;

          aggregated.push({
            id: notifId,
            type: 'new_member',
            category: 'group',
            // Hồ sơ phụ thuộc do người trong nhóm tạo, không tự "tham gia"
            title: mem.isDependent ? `Hồ sơ mới: ${mem.displayName}` : `Thành viên mới: ${mem.displayName}`,
            description: mem.isDependent
              ? `Đã thêm hồ sơ phụ thuộc ${mem.displayName}${mem.relationship ? ` (${mem.relationship})` : ''} vào nhóm.`
              : `${mem.displayName} vừa tham gia nhóm với vai trò ${mem.relationship || 'Thành viên'}.`,
            timeLabel: formatSmartRelativeTimeVN(memDate),
            icon: '👋',
            memberName: mem.displayName || 'Gia đình',
            isRead: readIds.includes(notifId),
            rawDate: memDate,
            data: { memberId: mem.id },
          });
        });
      }
    } catch (e) {
      console.warn('Lỗi tải thông báo gia đình:', e);
    }

    // Kiểm tra các tín hiệu cảnh báo cấp cứu SOS đang hoạt động trong gia đình
    if (activeMember?.familyId) {
      try {
        const sosAlerts = await emergencyService.getActiveAlerts(activeMember.familyId);
        if (Array.isArray(sosAlerts) && sosAlerts.length > 0) {
          for (const alert of sosAlerts) {
            const notifId = `sos_${alert.alertId || alert.triggeredAt}`;
            const mapUrl =
              alert.mapUrl ||
              (alert.location
                ? `https://www.google.com/maps/dir/?api=1&destination=${alert.location.latitude},${alert.location.longitude}`
                : undefined);
            aggregated.push({
              id: notifId,
              type: 'sos_emergency',
              category: 'group',
              title: `🚨 BÁO ĐỘNG SOS: ${alert.senderName || 'Người thân'}`,
              description: `Vị trí: ${alert.location?.address || 'Đã định vị GPS'}. Chạm vào để mở Google Maps dẫn đường ngay!`,
              timeLabel: formatSmartRelativeTimeVN(new Date(alert.triggeredAt || Date.now())),
              icon: '🚨',
              memberName: alert.senderName,
              isRead: readIds.includes(notifId),
              rawDate: new Date(alert.triggeredAt || Date.now()),
              data: {
                mapUrl,
                alert,
              },
            });
          }
        }
      } catch (err) {}
    }

    // Lọc trùng lặp id
    const seenIds = new Set<string>();
    const uniqueList = aggregated.filter((item) => {
      if (seenIds.has(item.id)) return false;
      seenIds.add(item.id);
      return true;
    });

    // Sắp xếp thông minh & gọn gàng:
    // 1. Chưa đọc lên trước đã đọc
    // 2. Mức độ ưu tiên khẩn cấp
    // 3. Thời gian mới nhất lên đầu
    uniqueList.sort((a, b) => {
      if (!a.isRead && b.isRead) return -1;
      if (a.isRead && !b.isRead) return 1;

      const getPriority = (item: AppNotification) => {
        if (item.type === 'sos_emergency') return 10;
        if (item.type === 'vitals_warning') return 4;
        if (item.type === 'reminder_due' && item.timeLabel.includes('Hôm nay')) return 3;
        if (item.type === 'vaccine_schedule' && item.timeLabel.includes('Hôm nay')) return 3;
        if (item.timeLabel.includes('Ngày mai')) return 2;
        return 0;
      };

      const prioDiff = getPriority(b) - getPriority(a);
      if (prioDiff !== 0) return prioDiff;

      const timeA = a.rawDate ? new Date(a.rawDate).getTime() : 0;
      const timeB = b.rawDate ? new Date(b.rawDate).getTime() : 0;
      return timeB - timeA;
    });

    setNotifications(uniqueList);
    setLoading(false);
  }, [activeMember, families, selfMember, user?.id, readIds, completedNotifIds]);

  useEffect(() => {
    refreshNotifications();
    const syncInterval = setInterval(() => {
      refreshNotifications();
    }, 8000);
    return () => clearInterval(syncInterval);
  }, [refreshNotifications]);

  // TỰ ĐỘNG RUNG VÀ ĐỔ CHUÔNG BÁO THỨC Y TẾ KHI TỚI GIỜ (TỰ ĐỘNG RUNG CHUÔNG, KHÔNG CẦN BẤM)
  useEffect(() => {
    const checkAndTriggerAutoAlarm = () => {
      // Nếu đang có chuông báo đang đổ thì không đè chuông mới
      if (activeAlarm) return;

      const now = new Date();
      const currentHours = now.getHours();
      const currentMinutes = now.getMinutes();
      const nowTotalMin = currentHours * 60 + currentMinutes;
      const todayYMD = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

      // Duyệt qua tất cả lịch nhắc của thành viên đang chọn
      for (const rem of memberReminders) {
        if (rem.isActive === false) continue;

        if (!isReminderActiveOnDate(rem, now)) continue;

        const times = rem.reminderTimes || [];

        for (const timeStr of times) {
          const shortTime = timeStr.length >= 5 ? timeStr.substring(0, 5) : timeStr;
          const [shStr, smStr] = shortTime.split(':');
          const sh = parseInt(shStr, 10);
          const sm = parseInt(smStr, 10);
          if (isNaN(sh) || isNaN(sm)) continue;

          const schedTotalMin = sh * 60 + sm;
          const diffMin = nowTotalMin - schedTotalMin;

          const notifId = reminderNotifId(rem.id, todayYMD, shortTime);
          const alarmKey = `${notifId}_${todayYMD}_${shortTime}`;

          // Nếu đã hoàn thành trong phiên hoặc đã rung chuông cho khung giờ này hôm nay -> Bỏ qua
          if (completedNotifIds.includes(notifId) || alarmedKeysRef.current.has(alarmKey)) continue;

          // Kiểm tra xem lịch nhắc này hôm nay đã hoàn tất ở backend chưa
          // Máy chủ trả giờ theo UTC (VD 01:00Z = 08:00 giờ VN) nên phải đổi sang giờ máy rồi mới so
          const isDoneToday = (rem.recentLogs || []).some((log) => logMatchesSlot(log, todayYMD, shortTime));
          if (isDoneToday) continue;

          // Tự động kích hoạt nếu đúng phút hiện tại hoặc vừa đến hạn trong vòng 10 phút qua
          if (diffMin >= 0 && diffMin <= 10) {
            alarmedKeysRef.current.add(alarmKey);

            const remMemberId = (rem as any).familyMemberId;
            const remMember = families?.find((f) => f.id === remMemberId);
            // Lịch của người phụ thuộc mà mình chăm sóc: ghi rõ tên để biết đang nhắc cho ai
            const forDependent = Boolean(remMember?.isDependent) && remMemberId !== selfMember?.id;
            const whoPrefix = forDependent ? `[${remMember?.displayName}] ` : '';
            const isMed = rem.reminderType === 'medication';
            const alarmPayload = {
              id: notifId,
              reminderId: rem.id,
              title: rem.title,
              time: shortTime,
              type: rem.reminderType || 'medication',
              dosage: rem.notes || (isMed ? 'Đã đến giờ uống thuốc theo đơn' : 'Đã đến giờ thực hiện'),
              memberName: remMember?.displayName || selfMember?.displayName || 'Bạn',
            };

            // 1. Kích hoạt thông báo thẳng ra màn hình như báo thức
            setActiveAlarm(alarmPayload);

            // 2. Gửi thông báo hệ thống ra màn hình chính của thiết bị
            sendReminderSystemNotification({
              title: `⏰ [Báo thức y tế] ${whoPrefix}${rem.title}`,
              body: forDependent
                ? `Đến giờ ${shortTime}, nhắc ${remMember?.displayName}: ${alarmPayload.dosage}`
                : `Đã đến giờ ${shortTime}: ${alarmPayload.dosage}`,
              reminderId: rem.id,
            });
            break;
          }
        }
      }
    };

    // Quét kiểm tra liên tục mỗi 5 giây
    const intervalTimer = setInterval(checkAndTriggerAutoAlarm, 5000);
    // Chạy kiểm tra ngay khi mở ứng dụng hoặc khi danh sách lịch nhắc cập nhật
    checkAndTriggerAutoAlarm();

    return () => clearInterval(intervalTimer);
  }, [memberReminders, activeAlarm, completedNotifIds, activeMember]);

  const markAsRead = (id: string) => {
    setReadIds((prev) => {
      const updated = prev.includes(id) ? prev : [...prev, id];
      storage.setItem(READ_IDS_KEY, JSON.stringify(updated));
      return updated;
    });
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
  };

  const markAllAsRead = () => {
    const allIds = notifications.map((n) => n.id);
    setReadIds((prev) => {
      const merged = Array.from(new Set([...prev, ...allIds]));
      storage.setItem(READ_IDS_KEY, JSON.stringify(merged));
      return merged;
    });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const completeReminderNotif = async (notifId: string, reminderId: string, scheduledTimeStr: string, status: 'completed' | 'skipped' = 'completed') => {
    setCompletedNotifIds((prev) => {
      const updated = prev.includes(notifId) ? prev : [...prev, notifId];
      storage.setItem(COMPLETED_IDS_KEY, JSON.stringify(updated));
      return updated;
    });
    setNotifications((prev) => prev.filter((n) => n.id !== notifId));

    try {
      const now = new Date();
      const todayYMD = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const timeClean = scheduledTimeStr.length === 5 ? `${scheduledTimeStr}:00` : scheduledTimeStr;
      const fullScheduledTime = `${todayYMD}T${timeClean}`;
      await remindersService.logReminderAction(reminderId, fullScheduledTime, status);
      setReminderActionVersion((v) => v + 1);
    } catch (e) {
      console.warn('Lỗi ghi nhận hành động lịch nhắc từ thông báo:', e);
    }
  };

  const dismissNotification = (id: string) => {
    setCompletedNotifIds((prev) => {
      const updated = prev.includes(id) ? prev : [...prev, id];
      storage.setItem(COMPLETED_IDS_KEY, JSON.stringify(updated));
      return updated;
    });
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  const restoreReminderNotif = (reminderId: string, dateKey: string, hhmm: string) => {
    const base = reminderNotifId(reminderId, dateKey, hhmm);
    setCompletedNotifIds((prev) => {
      const updated = prev.filter((id) => id !== base && id !== `${base}_today` && id !== `${base}_pre`);
      if (updated.length === prev.length) return prev;
      storage.setItem(COMPLETED_IDS_KEY, JSON.stringify(updated));
      return updated;
    });
    setReminderActionVersion((v) => v + 1);
  };

  const triggerAlarm = (data: any) => {
    if (data?.reminderId && data?.title) {
      sendReminderSystemNotification({
        title: data.title,
        body: `Đến giờ ${data.time || 'hôm nay'} - ${data.dosage || 'Vui lòng xác nhận'}`,
        reminderId: data.reminderId,
      });
    }
    setActiveAlarm(data);
  };

  const closeAlarm = () => {
    setActiveAlarm(null);
  };

  const checkInAlarm = async (data: any, status: 'completed' | 'skipped' = 'completed') => {
    if (data?.reminderId) {
      const now = new Date();
      const todayYMD = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const timeClean = (data.time || '08:00').substring(0, 5) + ':00';
      const fullScheduledTime = `${todayYMD}T${timeClean}`;
      const shortTime = (data.time || '08:00').substring(0, 5);

      // Đánh dấu alarmKey đã xử lý để không trigger lại trong ngày
      const alarmKey = `${data.id}_${todayYMD}_${shortTime}`;
      alarmedKeysRef.current.add(alarmKey);

      try {
        await remindersService.logReminderAction(data.reminderId, fullScheduledTime, status);
        setReminderActionVersion((v) => v + 1);
      } catch (e) {
        console.warn('Lỗi ghi nhận trạng thái lịch nhắc từ báo thức:', e);
      }

      // Ẩn khỏi danh sách thông báo
      if (data.id) {
        dismissNotification(data.id);
      }
    }
    setActiveAlarm(null);
    await refreshNotifications();
  };

  const skipAlarm = async (data: any) => {
    // Bỏ qua = ghi nhận 'skipped' vào DB giống như checkInAlarm
    await checkInAlarm(data, 'skipped');
  };

  const snoozeAlarm = (data: any) => {
    // Tắt alarm ngay
    setActiveAlarm(null);

    if (!data) return;

    // Block auto-trigger trong vòng 11 phút để tránh báo lại ngay
    const now = new Date();
    const todayYMD = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const shortTime = (data.time || '08:00').substring(0, 5);
    const snoozeBlockKey = `${data.id}_${todayYMD}_${shortTime}_snooze`;
    alarmedKeysRef.current.add(snoozeBlockKey);
    // Dùng alarmKey gốc để block auto-trigger trong 10 phút
    const originalAlarmKey = `${data.id}_${todayYMD}_${shortTime}`;
    alarmedKeysRef.current.add(originalAlarmKey);

    // Sau 10 phút: xóa block key để auto-trigger hoạt động lại, rồi hiện alarm
    setTimeout(() => {
      // Xóa block để alarm có thể trigger lại
      alarmedKeysRef.current.delete(originalAlarmKey);
      alarmedKeysRef.current.delete(snoozeBlockKey);

      // Gửi system notification ra màn hình chính (nếu app đang ở màn hình chính/khoá)
      if (data?.reminderId && data?.title) {
        sendReminderSystemNotification({
          title: `⏰ [Báo lại sau 10 phút] ${data.title}`,
          body: `Đã đến giờ nhắc lại sau 10 phút (${data.time || 'lịch nhắc'}) - ${data.dosage || 'Vui lòng xác nhận'}`,
          reminderId: data.reminderId,
        });
      }

      // Hiện thông báo thẳng ra màn hình như báo thức
      setActiveAlarm({ ...data, _snoozed: true });
    }, 10 * 60 * 1000);
  };

  const addAppNotification = useCallback((notif: AppNotification) => {
    setNotifications((prev) => [notif, ...prev.filter((n) => n.id !== notif.id)]);
  }, []);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        showModal,
        activeCategory,
        setActiveCategory,
        openModal: () => setShowModal(true),
        closeModal: () => setShowModal(false),
        refreshNotifications,
        addAppNotification,
        markAsRead,
        markAllAsRead,
        completeReminderNotif,
        dismissNotification,
        restoreReminderNotif,
        activeAlarm,
        triggerAlarm,
        closeAlarm,
        checkInAlarm,
        skipAlarm,
        snoozeAlarm,
        reminderActionVersion,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
};
