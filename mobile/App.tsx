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

// Thiết lập interceptor toàn cục cho Text và TextInput để Chế độ người cao tuổi
// tự động phóng chữ đồng bộ trên TẤT CẢ màn hình, modal và component trong ứng dụng
const installSeniorModeGlobalInterceptor = () => {
  const g = globalThis as any;
  if (g.__FHA_SENIOR_INTERCEPTOR_INSTALLED__) return;
  g.__FHA_SENIOR_INTERCEPTOR_INSTALLED__ = true;

  const origCreateElement = React.createElement;

  (React as any).createElement = function (type: any, props: any, ...children: any[]) {
    if (g.__FHA_SENIOR_MODE__ && props && (type === Text || type === TextInput || type?.displayName === 'Text' || type?.displayName === 'TextInput')) {
      const noScale = props.dataSet?.noSeniorScale === 'true';
      if (!noScale) {
        const flat = StyleSheet.flatten(props.style) || {};
        const rawFontSize = typeof flat.fontSize === 'number' ? flat.fontSize : 14;
        // Nếu fontSize đã được gọi qua scaleFont() (có phần dư 0.01), giữ nguyên và làm tròn
        const alreadyScaledByHook = Math.abs((rawFontSize % 1) - 0.01) < 0.002;

        if (alreadyScaledByHook) {
          const cleanSize = Math.round(rawFontSize);
          const cleanOverride: any = { fontSize: cleanSize };
          if (typeof flat.lineHeight === 'number' && Math.abs((flat.lineHeight % 1) - 0.01) < 0.002) {
            cleanOverride.lineHeight = Math.round(flat.lineHeight);
          }
          props = {
            ...props,
            style: [props.style, cleanOverride],
          };
        } else if (rawFontSize > 0 && rawFontSize <= 36) {
          const scaledFontSize = Math.round(rawFontSize * SENIOR_FONT_SCALE);
          const scaledOverride: any = { fontSize: scaledFontSize };
          if (typeof flat.lineHeight === 'number') {
            scaledOverride.lineHeight = Math.round(flat.lineHeight * SENIOR_FONT_SCALE);
          }
          props = {
            ...props,
            style: [props.style, scaledOverride],
          };
        }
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
  const { isDarkMode } = useThemeMode();
  const { isSeniorMode } = useSeniorMode();

  return (
    <View
      key={isSeniorMode ? 'senior-mode-on' : 'senior-mode-off'}
      style={[
        Platform.OS === 'web' ? styles.webFrame : styles.mobileFrame,
        { backgroundColor: colors.background }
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
