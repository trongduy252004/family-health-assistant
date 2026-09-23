import React, { createContext, useContext, useState, useEffect } from 'react';
import * as SecureStore from 'expo-secure-store';
import { applySeniorTypography } from '../theme/typography';

interface SeniorModeContextType {
  isSeniorMode: boolean;
  toggleSeniorMode: () => void;
  scaleFont: (baseSize: number) => number;
  scaleSpacing: (baseSpacing: number) => number;
}

const SeniorModeContext = createContext<SeniorModeContextType>({
  isSeniorMode: false,
  toggleSeniorMode: () => {},
  scaleFont: (size) => size,
  scaleSpacing: (pad) => pad,
});

export const SeniorModeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isSeniorMode, setIsSeniorMode] = useState<boolean>(false);

  useEffect(() => {
    const loadMode = async () => {
      try {
        const saved = await SecureStore.getItemAsync('fha_senior_mode');
        if (saved === 'true') {
          setIsSeniorMode(true);
          applySeniorTypography(true);
        }
      } catch (e) {
        try {
          if (typeof localStorage !== 'undefined') {
            const webSaved = localStorage.getItem('fha_senior_mode');
            if (webSaved === 'true') {
              setIsSeniorMode(true);
              applySeniorTypography(true);
            }
          }
        } catch (err) {}
      }
    };
    loadMode();
  }, []);

  const toggleSeniorMode = async () => {
    const nextState = !isSeniorMode;
    setIsSeniorMode(nextState);
    applySeniorTypography(nextState);
    try {
      await SecureStore.setItemAsync('fha_senior_mode', nextState ? 'true' : 'false');
    } catch (e) {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('fha_senior_mode', nextState ? 'true' : 'false');
        }
      } catch (err) {}
    }
  };

  const scaleFont = (baseSize: number) => {
    return isSeniorMode ? Math.round(baseSize * 1.3) : baseSize;
  };

  const scaleSpacing = (baseSpacing: number) => {
    return isSeniorMode ? Math.round(baseSpacing * 1.25) : baseSpacing;
  };

  return (
    <SeniorModeContext.Provider value={{ isSeniorMode, toggleSeniorMode, scaleFont, scaleSpacing }}>
      {children}
    </SeniorModeContext.Provider>
  );
};

export const useSeniorMode = () => useContext(SeniorModeContext);
