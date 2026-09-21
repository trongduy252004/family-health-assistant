import React from 'react';
import { StyleSheet, View, Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './src/context/AuthContext';
import { FamilyProvider } from './src/context/FamilyContext';
import { ToastProvider } from './src/context/ToastContext';
import { SeniorModeProvider } from './src/context/SeniorModeContext';
import { NotificationProvider } from './src/context/NotificationContext';
import { NotificationModal } from './src/components/common/NotificationModal';
import { RootNavigator } from './src/navigation/RootNavigator';
import { colors } from './src/theme';

export default function App() {
  return (
    <SafeAreaProvider>
      <View style={styles.outerContainer}>
        <View style={Platform.OS === 'web' ? styles.webFrame : styles.mobileFrame}>
          <ToastProvider>
            <SeniorModeProvider>
              <AuthProvider>
                <FamilyProvider>
                  <NotificationProvider>
                    <RootNavigator />
                    <NotificationModal />
                    <StatusBar style="dark" />
                  </NotificationProvider>
                </FamilyProvider>
              </AuthProvider>
            </SeniorModeProvider>
          </ToastProvider>
        </View>
      </View>
    </SafeAreaProvider>
  );
}


const styles = StyleSheet.create({
  outerContainer: {
    flex: 1,
    backgroundColor: Platform.OS === 'web' ? '#0F172A' : colors.background, // Sleek dark slate background on web preview
    justifyContent: 'center',
    alignItems: 'center',
  },
  webFrame: {
    width: '100%',
    maxWidth: 480,
    height: '100%',
    maxHeight: '100%',
    backgroundColor: colors.background,
    // Box shadow for sleek device card look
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
