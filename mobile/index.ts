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

    window.addEventListener('error', (event) => {
      // Suppress browser extension injection errors like "reading 'Bare'"
      if (event.message && (event.message.includes('Bare') || event.message.includes('chrome-extension'))) {
        event.preventDefault();
      }
    });
  }
}

import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
