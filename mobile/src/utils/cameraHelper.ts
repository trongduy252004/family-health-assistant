import { Platform, Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

export interface CapturedImageResult {
  uri: string;
  base64?: string;
  name?: string;
}

/**
 * Mở Camera chụp ảnh trực tiếp (Hỗ trợ cả Native Expo Go và Mobile Browser Web)
 */
export const takePhotoWithCamera = async (): Promise<CapturedImageResult | null> => {
  if (Platform.OS === 'web') {
    return new Promise((resolve) => {
      try {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        // Attribute capture="environment" kích hoạt camera sau của điện thoại trên trình duyệt di động
        input.setAttribute('capture', 'environment');
        input.style.display = 'none';

        input.onchange = (e: any) => {
          const file = e.target?.files?.[0];
          if (!file) {
            resolve(null);
            return;
          }
          const reader = new FileReader();
          reader.onload = () => {
            const dataUrl = reader.result as string;
            const cleanBase64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
            resolve({
              uri: dataUrl,
              base64: cleanBase64,
              name: file.name,
            });
          };
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(file);
        };

        // Huỷ chọn nếu người dùng đóng hộp thoại mà không chụp
        input.oncancel = () => resolve(null);

        document.body.appendChild(input);
        input.click();
        setTimeout(() => {
          if (document.body.contains(input)) {
            document.body.removeChild(input);
          }
        }, 1000);
      } catch (err) {
        console.warn('Lỗi mở camera web:', err);
        resolve(null);
      }
    });
  }

  // Trên thiết bị di động Native (Expo Go Android / iOS)
  try {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Quyền truy cập Camera',
        'Vui lòng cấp quyền mở Camera trong Cài đặt của điện thoại để chụp ảnh.'
      );
      return null;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 0.85,
      base64: true,
    });

    if (result.canceled || !result.assets || result.assets.length === 0) {
      return null;
    }

    const asset = result.assets[0];
    return {
      uri: asset.uri,
      base64: asset.base64 || undefined,
      name: asset.fileName || 'camera_photo.jpg',
    };
  } catch (error: any) {
    console.warn('Lỗi mở camera thiết bị:', error);
    Alert.alert('Không thể mở Camera', error?.message || 'Thiết bị không hỗ trợ hoặc xảy ra lỗi.');
    return null;
  }
};

/**
 * Chọn ảnh từ Thư viện (Album ảnh / Bộ sưu tập)
 */
export const pickPhotoFromGallery = async (): Promise<CapturedImageResult | null> => {
  if (Platform.OS === 'web') {
    return new Promise((resolve) => {
      try {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.style.display = 'none';

        input.onchange = (e: any) => {
          const file = e.target?.files?.[0];
          if (!file) {
            resolve(null);
            return;
          }
          const reader = new FileReader();
          reader.onload = () => {
            const dataUrl = reader.result as string;
            const cleanBase64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
            resolve({
              uri: dataUrl,
              base64: cleanBase64,
              name: file.name,
            });
          };
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(file);
        };

        input.oncancel = () => resolve(null);

        document.body.appendChild(input);
        input.click();
        setTimeout(() => {
          if (document.body.contains(input)) {
            document.body.removeChild(input);
          }
        }, 1000);
      } catch (err) {
        console.warn('Lỗi mở thư viện web:', err);
        resolve(null);
      }
    });
  }

  // Native Expo Go
  try {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Quyền truy cập Thư viện ảnh',
        'Vui lòng cấp quyền truy cập bộ sưu tập ảnh để chọn tài liệu.'
      );
      return null;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 0.85,
      base64: true,
    });

    if (result.canceled || !result.assets || result.assets.length === 0) {
      return null;
    }

    const asset = result.assets[0];
    return {
      uri: asset.uri,
      base64: asset.base64 || undefined,
      name: asset.fileName || 'gallery_photo.jpg',
    };
  } catch (error: any) {
    console.warn('Lỗi mở thư viện ảnh:', error);
    Alert.alert('Không thể mở Thư viện', error?.message || 'Xảy ra lỗi khi mở album ảnh.');
    return null;
  }
};

/**
 * Trích xuất mã mời gia đình từ kết quả quét QR (hỗ trợ cả JSON payload và plain code)
 */
export const extractInviteCodeFromRaw = (raw: string): string => {
  const trimmed = raw.trim();
  // Nếu là chuỗi JSON payload
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed.inviteCode) return String(parsed.inviteCode).toUpperCase();
      if (parsed.code) return String(parsed.code).toUpperCase();
    } catch {
      // bỏ qua lỗi json
    }
  }

  // Regex tìm mã dạng FH + 4-6 ký tự hoặc mã 6-8 chữ/số viết hoa
  const fhMatch = trimmed.match(/FH[A-Z0-9]{4,8}/i);
  if (fhMatch) {
    return fhMatch[0].toUpperCase();
  }

  const codeMatch = trimmed.match(/[A-Z0-9]{6,8}/i);
  if (codeMatch) {
    return codeMatch[0].toUpperCase();
  }

  return trimmed.toUpperCase();
};

/**
 * Quét nhận diện mã QR từ ảnh bằng Web BarcodeDetector API (trên trình duyệt điện thoại)
 */
export const scanQRFromImageUri = async (imageUri: string): Promise<string | null> => {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && 'BarcodeDetector' in window) {
    try {
      const BarcodeDetectorClass = (window as any).BarcodeDetector;
      const detector = new BarcodeDetectorClass({ formats: ['qr_code'] });
      
      const img = new (window as any).Image();
      img.crossOrigin = 'anonymous';
      img.src = imageUri;

      await new Promise((resolve, reject) => {
        img.onload = () => resolve(true);
        img.onerror = () => reject(new Error('Lỗi tải ảnh'));
      });

      const detected = await detector.detect(img);
      if (detected && detected.length > 0) {
        const raw = detected[0].rawValue || '';
        return extractInviteCodeFromRaw(raw);
      }
    } catch (e) {
      console.warn('BarcodeDetector không quét được:', e);
    }
  }
  return null;
};
