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

  // 2. Khi chạy trên trình duyệt Web public / Cloud deploy (cùng domain với backend)
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location) {
    const { hostname, origin } = window.location;
    if (
      origin &&
      hostname !== 'localhost' &&
      hostname !== '127.0.0.1' &&
      !origin.includes(':8081') &&
      !origin.includes(':19006')
    ) {
      return `${origin}/api`;
    }
    return RAILWAY_PRODUCTION_API;
  }

  // 3. Mặc định kết nối thẳng tới Railway Cloud 24/7 trên cả Android, iOS và Local Web
  // giúp mở app là chạy ngay tức thì mà không cần bật Backend trên máy tính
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

// Response Interceptor: Xử lý tập trung lỗi HTTP 401 & tự động chuyển sang Railway Cloud nếu LAN bị chặn Firewall
apiClient.interceptors.response.use(
  (response: AxiosResponse) => response,
  async (error: AxiosError) => {
    const originalConfig = error.config as (InternalAxiosRequestConfig & { _retriedCloud?: boolean }) | undefined;

    // Nếu gọi LAN IP port 5000 trên điện thoại bị chặn bởi Firewall / mạng trường -> tự động chuyển sang Railway Cloud
    if (
      !error.response &&
      originalConfig &&
      !originalConfig._retriedCloud &&
      apiClient.defaults.baseURL &&
      apiClient.defaults.baseURL !== RAILWAY_PRODUCTION_API &&
      apiClient.defaults.baseURL.includes(':5000/api')
    ) {
      originalConfig._retriedCloud = true;
      apiClient.defaults.baseURL = RAILWAY_PRODUCTION_API;
      originalConfig.baseURL = RAILWAY_PRODUCTION_API;
      return apiClient.request(originalConfig);
    }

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
