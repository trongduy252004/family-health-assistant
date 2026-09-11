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
