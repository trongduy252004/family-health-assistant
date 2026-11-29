import React from 'react';
import { StyleSheet, View, Platform, Text, TextInput } from 'react-native';
import { enableScreens } from 'react-native-screens';

if (Platform.OS === 'web') {
  enableScreens(false);
}

import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './src/context/AuthContext';
import { FamilyProvider } from './src/context/FamilyContext';
import { ToastProvider } from './src/context/ToastContext';
import { SeniorModeProvider, useSeniorMode, SENIOR_FONT_SCALE } from './src/context/SeniorModeContext';
import { ThemeProvider, useThemeMode } from './src/context/ThemeContext';
import { NotificationProvider, useNotifications } from './src/context/NotificationContext';
import { NotificationModal } from './src/components/common/NotificationModal';
import { MedicalAlarmModal } from './src/components/common/MedicalAlarmModal';
import { ErrorBoundary } from './src/components/common/ErrorBoundary';
import { RootNavigator } from './src/navigation/RootNavigator';
import { colors } from './src/theme';
import { useFonts } from 'expo-font';
import { APP_ICON_FONT } from './src/components/common/AppIcon';

const DARK_BG_MAP: Record<string, string> = {
  '#ffffff': '#1E293B',
  '#fff': '#1E293B',
  'white': '#1E293B',
  '#f8fafc': '#0F172A',
  '#f9fafb': '#0F172A',
  '#fafafa': '#0F172A',
  '#f1f5f9': '#334155',
  '#e2e8f0': '#334155',
  '#e6f4f1': '#133831',
  '#f0fdfa': '#112E2C',
  '#ecfdf5': '#064E3B',
  '#eff6ff': '#172554',
  '#fef2f2': '#450A0A',
  '#fffbeb': '#451A03',
  '#fefce8': '#422006',
};

const DARK_BORDER_MAP: Record<string, string> = {
  '#e2e8f0': '#334155',
  '#cbd5e1': '#475569',
  '#f1f5f9': '#334155',
  '#e5e7eb': '#334155',
  '#d1d5db': '#475569',
};

const DARK_TEXT_MAP: Record<string, string> = {
  '#0f172a': '#F8FAFC',
  '#1e293b': '#F1F5F9',
  '#111827': '#F8FAFC',
  '#1f2937': '#F1F5F9',
  '#334155': '#E2E8F0',
  '#374151': '#E2E8F0',
  '#475569': '#CBD5E1',
  '#64748b': '#94A3B8',
  '#000000': '#F8FAFC',
  '#000': '#F8FAFC',
  'black': '#F8FAFC',
};

// Thiết lập interceptor toàn cục cho Chế độ người cao tuổi (1.25x) và Chế độ giao diện tối (Dark Mode)
const installSeniorModeGlobalInterceptor = () => {
  const g = globalThis as any;
  if (g.__FHA_SENIOR_INTERCEPTOR_INSTALLED__) return;
  g.__FHA_SENIOR_INTERCEPTOR_INSTALLED__ = true;

  const origCreateElement = React.createElement;

  (React as any).createElement = function (type: any, props: any, ...children: any[]) {
    if (props && props.style) {
      const isTextLike = type === Text || type === TextInput || type?.displayName === 'Text' || type?.displayName === 'TextInput';
      let nextStyle = props.style;
      let styleChanged = false;

      if (g.__FHA_DARK_MODE__) {
        const flat = StyleSheet.flatten(props.style) || {};
        const darkOverride: any = {};
        if (typeof flat.backgroundColor === 'string') {
          const mappedBg = DARK_BG_MAP[flat.backgroundColor.trim().toLowerCase()];
          if (mappedBg) darkOverride.backgroundColor = mappedBg;
        }
        if (typeof flat.borderColor === 'string') {
          const mappedBd = DARK_BORDER_MAP[flat.borderColor.trim().toLowerCase()];
          if (mappedBd) darkOverride.borderColor = mappedBd;
        }
        if (typeof flat.borderTopColor === 'string') {
          const mappedBd = DARK_BORDER_MAP[flat.borderTopColor.trim().toLowerCase()];
          if (mappedBd) darkOverride.borderTopColor = mappedBd;
        }
        if (typeof flat.borderBottomColor === 'string') {
          const mappedBd = DARK_BORDER_MAP[flat.borderBottomColor.trim().toLowerCase()];
          if (mappedBd) darkOverride.borderBottomColor = mappedBd;
        }
        if (isTextLike && typeof flat.color === 'string') {
          const mappedText = DARK_TEXT_MAP[flat.color.trim().toLowerCase()];
          if (mappedText) darkOverride.color = mappedText;
        }
        if (Object.keys(darkOverride).length > 0) {
          nextStyle = [nextStyle, darkOverride];
          styleChanged = true;
        }
      }

      if (g.__FHA_SENIOR_MODE__ && isTextLike) {
        const noScale = props.dataSet?.noSeniorScale === 'true';
        if (!noScale) {
          const flat = StyleSheet.flatten(props.style) || {};
          const rawFontSize = typeof flat.fontSize === 'number' ? flat.fontSize : 14;
          const alreadyScaledByHook = Math.abs((rawFontSize % 1) - 0.01) < 0.002;

          if (alreadyScaledByHook) {
            const cleanSize = Math.round(rawFontSize);
            const cleanOverride: any = { fontSize: cleanSize };
            if (typeof flat.lineHeight === 'number' && Math.abs((flat.lineHeight % 1) - 0.01) < 0.002) {
              cleanOverride.lineHeight = Math.round(flat.lineHeight);
            }
            nextStyle = [nextStyle, cleanOverride];
            styleChanged = true;
          } else if (rawFontSize > 0 && rawFontSize <= 36) {
            const scaledFontSize = Math.round(rawFontSize * SENIOR_FONT_SCALE);
            const scaledOverride: any = { fontSize: scaledFontSize };
            if (typeof flat.lineHeight === 'number') {
              scaledOverride.lineHeight = Math.round(flat.lineHeight * SENIOR_FONT_SCALE);
            }
            nextStyle = [nextStyle, scaledOverride];
            styleChanged = true;
          }
        }
      }

      if (styleChanged) {
        props = { ...props, style: nextStyle };
      }
    }
    return origCreateElement.apply(this, [type, props, ...children] as any);
  };
};

installSeniorModeGlobalInterceptor();

function GlobalAlarmOverlay() {
  const { activeAlarm, closeAlarm, checkInAlarm, skipAlarm, snoozeAlarm } = useNotifications();
  return (
    <MedicalAlarmModal
      visible={Boolean(activeAlarm)}
      data={activeAlarm}
      onClose={closeAlarm}
      onComplete={checkInAlarm}
      onSkip={skipAlarm}
      onSnooze={snoozeAlarm}
    />
  );
}

function AppFrame() {
  const { isDarkMode, colors: themeColors } = useThemeMode();
  const { isSeniorMode } = useSeniorMode();

  return (
    <View
      key={`${isSeniorMode ? 'senior-on' : 'senior-off'}-${isDarkMode ? 'dark' : 'light'}`}
      style={[
        Platform.OS === 'web' ? styles.webFrame : styles.mobileFrame,
        { backgroundColor: themeColors.background }
      ]}
    >
      <ErrorBoundary fallbackTitle="Đã xảy ra sự cố trong phiên làm việc">
        <AuthProvider>
          <FamilyProvider>
            <NotificationProvider>
              <RootNavigator />
              <NotificationModal />
              <GlobalAlarmOverlay />
              <StatusBar style={isDarkMode ? 'light' : 'dark'} />
            </NotificationProvider>
          </FamilyProvider>
        </AuthProvider>
      </ErrorBoundary>
    </View>
  );
}

export default function App() {
  // Nạp font bộ icon (Material Design Icons) ngay khi mở app
  useFonts(APP_ICON_FONT);

  const appContent = (
    <ErrorBoundary fallbackTitle="Ứng dụng đang tự khôi phục...">
      <View style={styles.outerContainer}>
        <ToastProvider>
          <ThemeProvider>
            <SeniorModeProvider>
              <AppFrame />
            </SeniorModeProvider>
          </ThemeProvider>
        </ToastProvider>
      </View>
    </ErrorBoundary>
  );

  if (Platform.OS === 'web') {
    return appContent;
  }

  return <SafeAreaProvider>{appContent}</SafeAreaProvider>;
}

const styles = StyleSheet.create({
  outerContainer: {
    flex: 1,
    backgroundColor: Platform.OS === 'web' ? '#0F172A' : colors.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  webFrame: {
    width: '100%',
    maxWidth: 480,
    height: '100%',
    maxHeight: '100%',
    backgroundColor: colors.background,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 25,
    elevation: 10,
    overflow: 'hidden',
  },
  mobileFrame: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
});
