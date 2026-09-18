import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useFamily } from './FamilyContext';
import { remindersService } from '../api/reminders.service';
import { recordsService } from '../api/records.service';
import { vitalsService } from '../api/vitals.service';
import { Reminder, MedicalRecord, VitalSign } from '../types';

export type NotificationCategory = 'all' | 'reminders' | 'medical' | 'group';

export interface AppNotification {
  id: string;
  type: 'reminder_due' | 'medical_exam' | 'new_member' | 'group_info' | 'vitals_warning';
  category: 'reminders' | 'medical' | 'group';
  title: string;
  description: string;
  timeLabel: string;
  icon: string;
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
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { activeMember, families } = useFamily();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [activeCategory, setActiveCategory] = useState<NotificationCategory>('all');

  const refreshNotifications = useCallback(async () => {
    if (!activeMember?.memberId) {
      setNotifications([]);
      return;
    }

    setLoading(true);
    const aggregated: AppNotification[] = [];
    const todayStr = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
    const nowHHmm = `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;

    try {
      // 1. Lịch nhắc đã tới và chưa được xác nhận
      const reminderList = await remindersService.getMemberReminders(activeMember.memberId);
      reminderList.forEach((rem: Reminder) => {
        const times = rem.reminder_times || [];
        times.forEach((timeStr: string) => {
          // Rút gọn HH:mm
          const shortTime = timeStr.length >= 5 ? timeStr.substring(0, 5) : timeStr;
          // Nếu đã đến hoặc qua giờ nhắc hôm nay
          if (shortTime <= nowHHmm) {
            const notifId = `rem_${rem.id}_${shortTime}`;
            aggregated.push({
              id: notifId,
              type: 'reminder_due',
              category: 'reminders',
              title: `⏰ Lịch nhắc chưa xác nhận: ${rem.title}`,
              description: `Khung giờ ${shortTime} - ${rem.notes || 'Vui lòng xác nhận sau khi thực hiện'}`,
              timeLabel: `Hôm nay ${shortTime}`,
              icon: rem.reminder_type === 'medication' ? '💊' : rem.reminder_type === 'vaccination' ? '💉' : '⏰',
              isRead: readIds.includes(notifId),
              data: { reminderId: rem.id, scheduledTime: shortTime },
            });
          }
        });
      });
    } catch (e) {
      console.warn('Lỗi tải thông báo lịch nhắc:', e);
    }

    try {
      // 2. Lịch khám y tế của ngày hôm nay
      const recordList = await recordsService.getMemberRecords(activeMember.memberId);
      recordList.forEach((rec: MedicalRecord) => {
        const examDate = rec.examination_date || rec.examinationDate || '';
        if (examDate.startsWith(todayStr) || examDate === todayStr) {
          const notifId = `rec_${rec.id}`;
          aggregated.push({
            id: notifId,
            type: 'medical_exam',
            category: 'medical',
            title: `🏥 Lịch khám y tế hôm nay`,
            description: `${rec.medical_facility || rec.medicalFacility} - Lý do: ${rec.reason_for_visit || rec.reasonForVisit}`,
            timeLabel: `Hôm nay`,
            icon: '🩺',
            isRead: readIds.includes(notifId),
            data: { recordId: rec.id },
          });
        }
      });
    } catch (e) {
      console.warn('Lỗi tải thông báo bệnh án:', e);
    }

    try {
      // 3. Thành viên mới thêm / Thông báo nhóm gia đình
      if (families && families.length > 0) {
        families.forEach((mem) => {
          const notifId = `mem_${mem.member_id}`;
          aggregated.push({
            id: notifId,
            type: 'new_member',
            category: 'group',
            title: `👤 Thành viên nhóm: ${mem.display_name}`,
            description: `Vai trò: ${mem.relationship || mem.role} thuộc nhóm ${mem.family_name}`,
            timeLabel: `Gia đình`,
            icon: '👥',
            isRead: readIds.includes(notifId),
            data: { memberId: mem.member_id },
          });
        });
      }
    } catch (e) {
      console.warn('Lỗi tải thông báo gia đình:', e);
    }

    try {
      // 4. Cảnh báo sinh hiệu bất thường
      const vitalList = await vitalsService.getMemberVitalSigns(activeMember.memberId);
      const warningVitals = vitalList.filter(
        (v: VitalSign) => (v.warning_level || v.warningLevel) === 'warning' || (v.warning_level || v.warningLevel) === 'danger'
      );

      warningVitals.slice(0, 3).forEach((v: VitalSign) => {
        const notifId = `vit_${v.id}`;
        const isDanger = (v.warning_level || v.warningLevel) === 'danger';
        aggregated.push({
          id: notifId,
          type: 'vitals_warning',
          category: 'group',
          title: `${isDanger ? '🚨 Cảnh báo sinh hiệu nguy hiểm' : '⚠️ Cảnh báo sinh hiệu bất thường'}`,
          description: `Chỉ số đo lúc ${v.measured_at || v.measuredAt} cần được theo dõi sát sao.`,
          timeLabel: `Sinh hiệu`,
          icon: isDanger ? '🚨' : '⚠️',
          isRead: readIds.includes(notifId),
          data: { vitalId: v.id },
        });
      });
    } catch (e) {
      console.warn('Lỗi tải thông báo sinh hiệu:', e);
    }

    setNotifications(aggregated);
    setLoading(false);
  }, [activeMember, families, readIds]);

  useEffect(() => {
    refreshNotifications();
  }, [refreshNotifications]);

  const markAsRead = (id: string) => {
    setReadIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
  };

  const markAllAsRead = () => {
    const allIds = notifications.map((n) => n.id);
    setReadIds(allIds);
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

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
        markAsRead,
        markAllAsRead,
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
