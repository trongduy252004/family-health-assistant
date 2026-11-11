import { Vibration, Linking, Platform } from 'react-native';
import { emergencyService } from '../api/emergency.service';
import { sendReminderSystemNotification } from './notifications';
import { AppNotification } from '../context/NotificationContext';

let Location: any = null;
try {
  Location = require('expo-location');
} catch {}

export interface LocationResult {
  latitude: number;
  longitude: number;
  address: string;
  mapUrl: string;
}

/**
 * Rung phản hồi khi nhấn giữ nút SOS
 */
let vibrateInterval: any = null;

export const startHoldVibration = () => {
  try {
    if (Platform.OS === 'web') {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate([100, 100, 100]);
        vibrateInterval = setInterval(() => {
          if (typeof navigator !== 'undefined' && navigator.vibrate) {
            navigator.vibrate([100, 100, 100]);
          }
        }, 300);
      }
    } else {
      Vibration.vibrate([0, 120, 80, 120], true);
    }
  } catch (e) {
    console.warn('Lỗi rung khi giữ SOS:', e);
  }
};

export const stopHoldVibration = () => {
  try {
    if (vibrateInterval) {
      clearInterval(vibrateInterval);
      vibrateInterval = null;
    }
    Vibration.cancel();
  } catch (e) {
    console.warn('Lỗi dừng rung:', e);
  }
};

export const triggerSuccessVibration = () => {
  try {
    stopHoldVibration();
    if (Platform.OS === 'web') {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate([300, 150, 300]);
      }
    } else {
      Vibration.vibrate([0, 400, 150, 400]);
    }
  } catch (e) {
    console.warn('Lỗi rung hoàn tất:', e);
  }
};

/**
 * Lấy tọa độ GPS thực tế của người dùng hiện tại từ thiết bị.
 * Xin cấp quyền truy cập vị trí trực tiếp từ hệ điều hành / trình duyệt.
 */
export const getCurrentLocation = async (): Promise<LocationResult> => {
  const toLocationResult = async (latitude: number, longitude: number): Promise<LocationResult> => {
    const lat = Number(latitude.toFixed(6));
    const lng = Number(longitude.toFixed(6));
    let addressText = `Vị trí định vị GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;

    try {
      if (Platform.OS !== 'web' && Location && Location.reverseGeocodeAsync) {
        const places = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
        if (places && places.length > 0) {
          const p = places[0];
          const parts = [p.name, p.streetNumber, p.street, p.subregion || p.district, p.city || p.region].filter(Boolean);
          if (parts.length > 0) {
            addressText = parts.join(', ');
          }
        }
      } else {
        const geoUrl = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`;
        const res = await fetch(geoUrl, { headers: { 'Accept-Language': 'vi' } });
        if (res.ok) {
          const data = await res.json();
          if (data && data.display_name) {
            addressText = data.display_name;
          }
        }
      }
    } catch (e) {
      console.warn('Lỗi reverse geocode:', e);
    }

    return {
      latitude: lat,
      longitude: lng,
      address: addressText,
      mapUrl: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
    };
  };

  // 1. Xin cấp quyền và lấy tọa độ GPS trực tiếp từ thiết bị bằng expo-location
  try {
    if (Location && Location.requestForegroundPermissionsAsync) {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        const pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        if (pos?.coords) {
          return await toLocationResult(pos.coords.latitude, pos.coords.longitude);
        }
      } else {
        console.warn('Quyền truy cập vị trí bị từ chối:', status);
      }
    }
  } catch (err) {
    console.warn('Lỗi khi xin quyền qua expo-location:', err);
  }

  // 2. Dự phòng: Dùng navigator.geolocation chuẩn của trình duyệt / Web View
  if (typeof navigator !== 'undefined' && navigator.geolocation) {
    try {
      const browserPos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
          resolve,
          reject,
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
      });
      if (browserPos?.coords) {
        return await toLocationResult(browserPos.coords.latitude, browserPos.coords.longitude);
      }
    } catch (browserErr) {
      console.warn('Lỗi navigator.geolocation:', browserErr);
    }
  }

  // 3. Nếu người dùng từ chối cấp quyền hoặc thiết bị không có GPS, trả về thông báo rõ ràng
  return {
    latitude: 0,
    longitude: 0,
    address: 'Chưa lấy được vị trí hiện tại (Vui lòng bật GPS và cho phép truy cập vị trí)',
    mapUrl: 'https://www.google.com/maps',
  };
};

export interface ExecuteSOSParams {
  familyId?: string;
  memberId?: string;
  senderName?: string;
  user?: any;
  families?: any[];
  addAppNotification?: (notif: AppNotification) => void;
  onSuccess?: (sosData: any) => void;
}

/**
 * Thực hiện trọn vẹn quy trình cứu hộ khẩn cấp SOS:
 * 1. Định vị GPS & tạo link Google Maps dẫn đường
 * 2. Gửi tín hiệu SOS đến máy chủ / gia đình
 * 3. Gửi thông báo đến chuông thông báo ứng dụng (In-app notification)
 * 4. Gửi thông báo đến thanh thông báo của thiết bị (System Notification banner)
 * 5. Tự động gọi cho số điện thoại khẩn cấp đã lưu trong trang cá nhân
 */
export const executeEmergencySOS = async ({
  familyId,
  memberId,
  senderName,
  user,
  families,
  addAppNotification,
  onSuccess,
}: ExecuteSOSParams): Promise<any> => {
  triggerSuccessVibration();

  // 1. Lấy vị trí GPS thực tế
  const loc = await getCurrentLocation();
  const name = senderName || user?.full_name || 'Thành viên gia đình';

  let sosData: any = null;

  // 2. Gửi tín hiệu đến Backend nếu có familyId & memberId
  if (familyId && memberId) {
    try {
      sosData = await emergencyService.triggerSOS({
        familyId,
        familyMemberId: memberId,
        latitude: loc.latitude,
        longitude: loc.longitude,
        address: loc.address,
        message: 'Khẩn cấp! Tôi đang cần cứu hộ y tế ngay lập tức!',
      });
    } catch (e) {
      console.warn('Lỗi gọi API SOS, dùng dữ liệu fallback:', e);
    }
  }

  // Fallback cấu trúc dữ liệu SOS nếu backend ngoại tuyến
  if (!sosData) {
    sosData = {
      alertId: `sos_${Date.now()}`,
      senderName: name,
      location: loc,
      mapUrl: loc.mapUrl,
      triggeredAt: new Date().toISOString(),
    };
  }

  // 3. Gửi thông báo ra thanh thông báo của thiết bị (System Notification)
  try {
    await sendReminderSystemNotification({
      title: '🚨 BÁO ĐỘNG CẤP CỨU SOS!',
      body: `${name} vừa phát tín hiệu SOS tại ${loc.address}. Nhấn để mở Google Maps dẫn đường ngay!`,
      data: {
        type: 'sos_emergency',
        mapUrl: loc.mapUrl,
        latitude: loc.latitude,
        longitude: loc.longitude,
        senderName: name,
      },
    });
  } catch (e) {
    console.warn('Lỗi gửi thông báo hệ thống:', e);
  }

  // 4. Gửi thông báo về chuông thông báo trong ứng dụng (In-app Notification)
  if (addAppNotification) {
    const appNotif: AppNotification = {
      id: `sos_${Date.now()}`,
      type: 'sos_emergency',
      category: 'group',
      title: `🚨 CẤP CỨU SOS: ${name}`,
      description: `Định vị: ${loc.address}. Chạm vào để mở Google Maps dẫn đường đến ngay!`,
      timeLabel: 'Vừa xong',
      icon: '🚨',
      memberName: name,
      isRead: false,
      rawDate: new Date(),
      data: {
        mapUrl: loc.mapUrl,
        latitude: loc.latitude,
        longitude: loc.longitude,
        alert: sosData,
      },
    };
    addAppNotification(appNotif);
  }

  if (onSuccess) {
    onSuccess(sosData);
  }

  // 5. Tự động gọi cho số điện thoại khẩn cấp đã lưu trong trang cá nhân
  const emergencyPhone =
    user?.emergencyPhone ||
    user?.emergency_phone ||
    families?.find((f) => f && f.role === 'owner' && f.phone)?.phone;

  if (emergencyPhone && String(emergencyPhone).trim()) {
    const cleanPhone = String(emergencyPhone).replace(/\s+/g, '');
    const callUrl = `tel:${cleanPhone}`;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(callUrl);
    } else {
      Linking.openURL(callUrl).catch(() => {
        Linking.openURL('tel:115').catch(() => {});
      });
    }
  } else {
    // Nếu chưa lưu SĐT người thân, gọi trực tiếp 115 (Cấp cứu)
    const callUrl = 'tel:115';
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(callUrl);
    } else {
      Linking.openURL(callUrl).catch(() => {});
    }
  }

  return sosData;
};
