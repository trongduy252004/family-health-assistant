import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/** Lưu tùy chọn giao diện nhỏ trên máy: SecureStore trên điện thoại, localStorage trên web. */
export const getPref = async (key: string): Promise<string | null> => {
  if (Platform.OS === 'web') {
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  }
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
};

export const setPref = async (key: string, value: string): Promise<void> => {
  if (Platform.OS === 'web') {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
    } catch {}
    return;
  }
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {}
};
