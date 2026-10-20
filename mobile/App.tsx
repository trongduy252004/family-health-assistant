import React from 'react';
import { StyleSheet, View, Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './src/context/AuthContext';
import { FamilyProvider } from './src/context/FamilyContext';
import { ToastProvider } from './src/context/ToastContext';
import { SeniorModeProvider } from './src/context/SeniorModeContext';
import { ThemeProvider, useThemeMode } from './src/context/ThemeContext';
import { NotificationProvider, useNotifications } from './src/context/NotificationContext';
import { NotificationModal } from './src/components/common/NotificationModal';
import { MedicalAlarmModal } from './src/components/common/MedicalAlarmModal';
import { RootNavigator } from './src/navigation/RootNavigator';
import { colors } from './src/theme';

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

  return (
    <View
      style={[
        Platform.OS === 'web' ? styles.webFrame : styles.mobileFrame,
        { backgroundColor: colors.background }
      ]}
    >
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
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <View style={styles.outerContainer}>
        <ToastProvider>
          <ThemeProvider>
            <SeniorModeProvider>
              <AppFrame />
            </SeniorModeProvider>
          </ThemeProvider>
        </ToastProvider>
      </View>
    </SafeAreaProvider>
  );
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
