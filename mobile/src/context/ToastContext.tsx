import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { colors, typography, spacing, borderRadius, shadows } from '../theme';

import { AppIcon } from '../components/common/AppIcon';
export type ToastType = 'success' | 'error' | 'warning' | 'info';

interface ToastOptions {
  duration?: number;
}

interface ToastContextType {
  showToast: (message: string, type?: ToastType, options?: ToastOptions) => void;
  showSuccess: (message: string) => void;
  showError: (message: string) => void;
  showWarning: (message: string) => void;
  showInfo: (message: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

interface ToastViewState {
  toast: { id: number; message: string; type: ToastType } | null;
  translateY: Animated.Value;
  opacity: Animated.Value;
  hideToast: () => void;
  toastTop: number;
}

// Trạng thái hiển thị toast, dùng chung cho mọi nơi vẽ toast (gốc app và bên trong từng Modal)
const ToastViewContext = createContext<ToastViewState | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toast, setToast] = useState<{
    id: number;
    message: string;
    type: ToastType;
  } | null>(null);
  const insets = useContext(SafeAreaInsetsContext);
  const toastTop = Platform.OS === 'web' ? 20 : (insets?.top ?? 24) + 8;

  const translateY = useRef(new Animated.Value(-100)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const timerRef = useRef<any>(null);

  const hideToast = useCallback(() => {
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: -100,
        duration: 250,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start(() => {
      setToast(null);
    });
  }, [translateY, opacity]);

  const showToast = useCallback(
    (message: string, type: ToastType = 'info', options?: ToastOptions) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }

      const id = Date.now();
      setToast({ id, message, type });

      translateY.setValue(-80);
      opacity.setValue(0);

      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 12,
          friction: 7,
          tension: 40,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 250,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]).start();

      const duration = options?.duration || 3500;
      timerRef.current = setTimeout(() => {
        hideToast();
      }, duration);
    },
    [translateY, opacity, hideToast]
  );

  const showSuccess = useCallback((msg: string) => showToast(msg, 'success'), [showToast]);
  const showError = useCallback((msg: string) => showToast(msg, 'error'), [showToast]);
  const showWarning = useCallback((msg: string) => showToast(msg, 'warning'), [showToast]);
  const showInfo = useCallback((msg: string) => showToast(msg, 'info'), [showToast]);

  const viewState = React.useMemo(
    () => ({ toast, translateY, opacity, hideToast, toastTop }),
    [toast, translateY, opacity, hideToast, toastTop]
  );

  return (
    <ToastContext.Provider value={{ showToast, showSuccess, showError, showWarning, showInfo }}>
      <ToastViewContext.Provider value={viewState}>
        {children}
        <ToastHost />
      </ToastViewContext.Provider>
    </ToastContext.Provider>
  );
};

const TOAST_STYLES: Record<ToastType, { bg: string; border: string; icon: string; textColor: string }> = {
  success: { bg: '#ECFDF5', border: '#10B981', icon: '✅', textColor: '#065F46' },
  error: { bg: '#FEF2F2', border: '#EF4444', icon: '❌', textColor: '#991B1B' },
  warning: { bg: '#FFFBEB', border: '#F59E0B', icon: '⚠️', textColor: '#92400E' },
  info: { bg: '#EFF6FF', border: '#3B82F6', icon: 'ℹ️', textColor: '#1E40AF' },
};

/**
 * Vẽ toast đang hiển thị. Đặt một bản ở gốc app và một bản trong mỗi Modal (xem SafeModal),
 * vì Modal phủ lên toàn bộ app (cửa sổ riêng trên điện thoại, lớp cuối body trên web) nên toast
 * chỉ ở gốc app sẽ bị che khi gọi từ trong Modal.
 */
export const ToastHost: React.FC = () => {
  const view = useContext(ToastViewContext);
  if (!view?.toast) return null;
  const { toast, translateY, opacity, hideToast, toastTop } = view;
  const look = TOAST_STYLES[toast.type] || TOAST_STYLES.info;

  return (
    <View pointerEvents="box-none" style={[styles.toastContainer, { top: toastTop }]}>
      <Animated.View
        style={[
          styles.toastBanner,
          shadows.medium,
          {
            backgroundColor: look.bg,
            borderColor: look.border,
            transform: [{ translateY }],
            opacity,
          },
        ]}
      >
        <TouchableOpacity activeOpacity={0.8} onPress={hideToast} style={styles.toastInner}>
          <AppIcon name={look.icon} style={styles.toastIcon} standalone />
          <Text style={[styles.toastMessage, { color: look.textColor }]} numberOfLines={3}>
            {toast.message}
          </Text>
          <AppIcon name="close" style={styles.closeBtn} standalone />
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};

const styles = StyleSheet.create({
  toastContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 99999,
    alignItems: 'center',
    paddingHorizontal: spacing.md,
  },
  toastBanner: {
    width: '100%',
    maxWidth: 440,
    borderRadius: borderRadius.md,
    borderLeftWidth: 5,
    borderWidth: 1,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    overflow: 'hidden',
  },
  toastInner: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  toastIcon: {
    fontSize: 18,
    marginRight: spacing.sm,
  },
  toastMessage: {
    flex: 1,
    ...typography.caption,
    fontWeight: '600',
    lineHeight: 18,
  },
  closeBtn: {
    fontSize: 14,
    color: colors.textSecondary,
    paddingLeft: spacing.sm,
    fontWeight: 'bold',
  },
});
