import { Platform } from 'react-native';

let Notifications: any = null;
try {
  Notifications = require('expo-notifications');
  if (Notifications && Notifications.setNotificationHandler) {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });
  }
} catch (e) {
  console.log('expo-notifications module not loaded, using fallback notification handler');
}

// 1. Đăng ký quyền thông báo & lấy Token FCM
export const registerForPushNotificationsAsync = async (): Promise<string | null> => {
  if (Platform.OS === 'web' || !Notifications) return null;

  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.warn('Người dùng chưa cấp quyền nhận thông báo.');
      return null;
    }

    const tokenData = await Notifications.getExpoPushTokenAsync();
    return tokenData.data;
  } catch (error) {
    console.warn('Lỗi lấy push token thông báo:', error);
    return null;
  }
};

// 2. Đặt lịch thông báo nhắc uống thuốc Offline (Local Notification)
export const scheduleMedicationReminder = async ({
  title,
  body,
  hour,
  minute,
}: {
  title: string;
  body: string;
  hour: number;
  minute: number;
}): Promise<string | null> => {
  if (Platform.OS === 'web' || !Notifications) return null;

  try {
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: `⏰ ${title}`,
        body: body,
        sound: true,
        priority: Notifications.AndroidNotificationPriority?.HIGH,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes?.DAILY,
        hour,
        minute,
      },
    });
    return id;
  } catch (error) {
    console.warn('Lỗi lên lịch nhắc nhở:', error);
    return null;
  }
};

// 3. Gửi thông báo cảnh báo tức thì khi sinh hiệu vượt ngưỡng
export const sendVitalWarningNotification = async ({
  title,
  body,
}: {
  title: string;
  body: string;
}): Promise<void> => {
  if (Platform.OS === 'web' || !Notifications) return;

  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `🚨 ${title}`,
        body: body,
        sound: true,
        priority: Notifications.AndroidNotificationPriority?.MAX,
      },
      trigger: null,
    });
  } catch (error) {
    console.warn('Lỗi gửi cảnh báo sinh hiệu:', error);
  }
};

/** Đồng bộ nhắc tiêm cục bộ trên thiết bị của người chăm sóc chính. */
export const syncVaccineReminders = async (
  vaccines: Array<{ id: string; vaccine_name: string; dose_name: string; scheduled_date: string; status: string; target_age_group?: string; advance_alert_days?: number }>,
  memberName: string,
  memberId: string,
): Promise<void> => {
  if (Platform.OS === 'web' || !Notifications) return;
  try {
    const permission = await Notifications.getPermissionsAsync();
    if (permission.status !== 'granted') return;

    const existing = await Notifications.getAllScheduledNotificationsAsync();
    for (const notification of existing) {
      if (notification.content?.data?.kind === 'vaccine-reminder' && notification.content?.data?.memberId === memberId) {
        await Notifications.cancelScheduledNotificationAsync(notification.identifier);
      }
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const items = vaccines
      .filter((v) => v.status !== 'completed' && !/lựa chọn|dịch vụ|tham khảo|không phải lịch thường quy/i.test(v.target_age_group || ''))
      .map((v) => ({ ...v, due: new Date(`${v.scheduled_date.slice(0, 10)}T09:00:00`) }))
      .filter((v) => !Number.isNaN(v.due.getTime()) && v.due.getTime() >= today.getTime() && v.due.getTime() <= today.getTime() + 180 * 86400000);

    for (const v of items) {
      const daysBefore = Math.max(1, Math.min(v.advance_alert_days ?? 3, 30));
      const remind = new Date(v.due);
      remind.setDate(remind.getDate() - daysBefore);
      const points = [remind, v.due].filter((d) => d.getTime() > Date.now());
      for (const [i, date] of points.entries()) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: i === 0 ? 'Sắp đến lịch tiêm' : 'Hôm nay đến lịch tiêm',
            body: `${memberName}: ${v.vaccine_name} — ${v.dose_name}`,
            sound: true,
            data: { kind: 'vaccine-reminder', vaccineId: v.id, memberId },
          },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
        });
      }
    }
  } catch (error) {
    console.warn('Lỗi đồng bộ nhắc lịch tiêm:', error);
  }
};

export const requestLocalNotificationPermission = async (): Promise<boolean> => {
  if (Platform.OS === 'web' || !Notifications) return false;
  try {
    const current = await Notifications.getPermissionsAsync();
    const result = current.status === 'granted' ? current : await Notifications.requestPermissionsAsync();
    return result.status === 'granted';
  } catch (error) {
    console.warn('Lỗi xin quyền thông báo:', error);
    return false;
  }
};

export const sendReminderSystemNotification = async ({
  title,
  body,
  reminderId,
}: {
  title: string;
  body: string;
  reminderId?: string;
}): Promise<void> => {
  if (Platform.OS === 'web' || !Notifications) return;

  try {
    const permission = await Notifications.getPermissionsAsync();
    if (permission.status !== 'granted') return;

    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
        data: reminderId ? { reminderId } : {},
        priority: Notifications.AndroidNotificationPriority?.MAX,
      },
      trigger: null,
    });
  } catch (error) {
    console.warn('Lỗi gửi thông báo hệ thống cho lịch nhắc:', error);
  }
};
