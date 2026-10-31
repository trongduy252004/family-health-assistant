import axios, { InternalAxiosRequestConfig, AxiosResponse, AxiosError } from 'axios';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import Constants from 'expo-constants';

const TOKEN_KEY = 'user_token';
const RAILWAY_PRODUCTION_API = 'https://family-health-assistant-production-5478.up.railway.app/api';

const getBaseUrl = (): string => {
  // 1. Ưu tiên biến môi trường public nếu được cấu hình
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }

  // 2. Khi chạy trên trình duyệt Web (Mobile Web hoặc Public Link cho Giảng viên)
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location) {
    const { port, origin } = window.location;
    // Nếu đang mở qua cổng dev của Expo (8081 / 19006) -> gọi thẳng tới Railway Cloud 24/7 để không cần bật backend local
    if (port === '8081' || port === '19006') {
      return RAILWAY_PRODUCTION_API;
    }
    // Nếu mở qua Railway Cloud hoặc cổng 5000/3000 có proxy -> gọi cùng origin
    return `${origin}/api`;
  }

  // 3. Mặc định gọi thẳng tới Railway Cloud 24/7 để điện thoại ở bất kỳ mạng nào cũng hoạt động
  return RAILWAY_PRODUCTION_API;
};

export const apiClient = axios.create({
  baseURL: getBaseUrl(),
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Helper lưu trữ đa nền tảng (Web localStorage & Mobile SecureStore)
export const storage = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === 'web') {
      try {
        return localStorage.getItem(key);
      } catch (e) {
        return null;
      }
    }
    try {
      return await SecureStore.getItemAsync(key);
    } catch (e) {
      return null;
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      try {
        localStorage.setItem(key, value);
      } catch (e) {}
      return;
    }
    try {
      await SecureStore.setItemAsync(key, value);
    } catch (e) {}
  },
  async deleteItem(key: string): Promise<void> {
    if (Platform.OS === 'web') {
      try {
        localStorage.removeItem(key);
      } catch (e) {}
      return;
    }
    try {
      await SecureStore.deleteItemAsync(key);
    } catch (e) {}
  },
};

// Request Interceptor: Tự động đính kèm token JWT
apiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    try {
      const token = await storage.getItem(TOKEN_KEY);
      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch (error) {
      console.warn('Lỗi đọc user_token:', error);
    }
    return config;
  },
  (error: AxiosError) => Promise.reject(error)
);

type UnauthorizedHandler = () => void;
let onUnauthorizedCallback: UnauthorizedHandler | null = null;

export const setUnauthorizedHandler = (handler: UnauthorizedHandler) => {
  onUnauthorizedCallback = handler;
};

// Response Interceptor: Xử lý tập trung các lỗi HTTP 401
apiClient.interceptors.response.use(
  (response: AxiosResponse) => response,
  async (error: AxiosError) => {
    if (error.response && error.response.status === 401) {
      try {
        await storage.deleteItem(TOKEN_KEY);
      } catch (e) {
        console.warn('Lỗi xoá token:', e);
      }
      if (onUnauthorizedCallback) {
        onUnauthorizedCallback();
      }
    }
    return Promise.reject(error);
  }
);

export { TOKEN_KEY };
