import React, { createContext, useContext, useState, useEffect } from 'react';
import * as SecureStore from 'expo-secure-store';
import { colors } from '../theme/colors';

interface ThemeContextType {
  isDarkMode: boolean;
  toggleDarkMode: () => void;
  colors: typeof colors;
}

const ThemeContext = createContext<ThemeContextType>({
  isDarkMode: false,
  toggleDarkMode: () => {},
  colors,
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isDarkMode, setIsDarkMode] = useState<boolean>(false);

  useEffect(() => {
    const loadTheme = async () => {
      try {
        const saved = await SecureStore.getItemAsync('fha_theme_mode');
        if (saved === 'dark') {
          setIsDarkMode(true);
        }
      } catch (e) {
        try {
          if (typeof localStorage !== 'undefined') {
            const webSaved = localStorage.getItem('fha_theme_mode');
            if (webSaved === 'dark') {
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

  return (
    <ThemeContext.Provider value={{ isDarkMode, toggleDarkMode, colors }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useThemeMode = () => useContext(ThemeContext);
