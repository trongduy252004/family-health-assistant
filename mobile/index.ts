import { registerRootComponent } from 'expo';
import { Platform } from 'react-native';
import { enableScreens } from 'react-native-screens';

// Disable native screen primitives on Web to prevent [TypeError: Cannot read properties of undefined (reading '$$typeof')]
if (Platform.OS === 'web') {
  enableScreens(false);

  if (typeof window !== 'undefined') {
    window.addEventListener('unhandledrejection', (event) => {
      console.warn('Unhandled promise rejection caught:', event.reason);
      event.preventDefault();
    });

    window.addEventListener('error', (event) => 