import React, { createContext, useContext, useState, useEffect } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { colors as lightColors, darkColors } from '../theme/colors';

interface ThemeContextType {
  isDarkMode: boolean;
  toggleDarkMode: () => void;
  colors: typeof lightColors;
}

const ThemeContext = createContext<ThemeContextType>({
  isDarkMode: false,
  toggleDarkMode: () => {},
  colors: lightColors,
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isDarkMode, setIsDarkMode] = useState<boolean>(false);

  const syncGlobalDarkFlag = (enabled: boolean) => {
    (globalThis as any).__FHA_DARK_MODE__ = enabled;
  };

  useEffect(() => {
    const loadTheme = async () => {
      try {
        const saved = await SecureStore.getItemAsync('fha_theme_mode');
        if (saved === 'dark') {
          syncGlobalDarkFlag(true);
          setIsDarkMode(true);
        }
      } catch (e) {
        try {
          if (typeof localStorage !== 'undefined') {
            const webSaved = localStorage.getItem('fha_theme_mode');
            if (webSaved === 'dark') {
              syncGlobalDarkFlag(true);
              setIsDarkMode(true);
            }
          }
        } catch (err) {}
      }
    };
    loadTheme();
  }, []);

  const toggleDarkMode = async () => {
    const nextState = !isDarkMode;
    syncGlobalDarkFlag(nextState);
    setIsDarkMode(nextState);
    try {
      await SecureStore.setItemAsync('fha_theme_mode', nextState ? 'dark' : 'light');
    } catch (e) {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('fha_theme_mode', nextState ? 'dark' : 'light');
        }
      } catch (err) {}
    }
  };

  const activeColors = isDarkMode ? darkColors : lightColors;

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.documentElement.style.colorScheme = isDarkMode ? 'dark' : 'light';
      document.body.style.backgroundColor = activeColors.background;
    }
  }, [isDarkMode, activeColors.background]);

  return (
    <ThemeContext.Provider value={{ isDarkMode, toggleDarkMode, colors: activeColors }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useThemeMode = () => useContext(ThemeContext);
