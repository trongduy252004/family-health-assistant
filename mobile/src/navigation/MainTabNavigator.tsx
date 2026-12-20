import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Platform, useWindowDimensions, Keyboard } from 'react-native';
import { BottomTabBarProps, createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { MainTabParamList } from '../types';
import { HomeScreen } from '../screens/home/HomeScreen';
import { VitalsScreen } from '../screens/vitals/VitalsScreen';
import { MedicalRecordsScreen } from '../screens/records/MedicalRecordsScreen';
import { RemindersScreen } from '../screens/reminders/RemindersScreen';
import { AIChatScreen } from '../screens/ai/AIChatScreen';
import { ProfileScreen } from '../screens/profile/ProfileScreen';
import { colors, typography, spacing } from '../theme';
import { useThemeMode } from '../context/ThemeContext';
import { useSeniorMode } from '../context/SeniorModeContext';

import { AppIcon, AppIconName } from '../components/common/AppIcon';
const Tab = createBottomTabNavigator<MainTabParamList>();

const TabIcon = ({
  icon,
  iconActive,
  focused,
  label,
}: {
  icon: AppIconName;
  iconActive: AppIconName;
  focused: boolean;
  label: string;
}) => {
  const { isDarkMode, colors: themeColors } = useThemeMode();
  const { isSeniorMode } = useSeniorMode();
  const nativeDark = Platform.OS !== 'web' && isDarkMode;
  return (
    <View
      style={[
        styles.tabItem,
        focused && styles.tabItemActive,
        focused && nativeDark && { backgroundColor: '#133831', borderColor: 'rgba(20, 184, 150, 0.4)' },
      ]}
    >
      <AppIcon
        name={focused ? iconActive : icon}
        size={isSeniorMode ? 26 : 22}
        color={focused ? themeColors.primary : themeColors.textSecondary}
        style={[styles.iconText, focused && styles.iconTextActive]}
      />
      <Text
        style={[
          styles.labelText,
          { color: focused ? themeColors.primary : themeColors.textSecondary },
          focused && styles.labelTextActive,
          // Cỡ chữ nhãn cố định theo chế độ, không để bộ phóng chữ toàn cục làm tràn rồi tự thu nhỏ
          { fontSize: isSeniorMode ? 12.01 : 10.01 },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </View>
  );
};

const ScrollableTabBar = ({ state, descriptors, navigation }: BottomTabBarProps) => {
  const { isDarkMode, colors: themeColors } = useThemeMode();
  const { isSeniorMode } = useSeniorMode();
  const { width } = useWindowDimensions();
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const showSub = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  if (Platform.OS === 'android' && keyboardVisible) {
    return null;
  }

  const nativeDark = Platform.OS !== 'web' && isDarkMode;
  const visibleCount = state.routes.filter((route) => route.name !== 'RecordsTab').length || 1;
  // Chia đều bề ngang màn hình cho các nút (trên web khung app tối đa 480px)
  const effectiveWidth = Platform.OS === 'web' ? Math.min(width, 480) : width;
  const buttonWidth = Math.max(isSeniorMode ? 70 : 64, Math.floor((effectiveWidth - 8) / visibleCount));
  const buttonHeight = isSeniorMode ? 62 : 52;
  return (
    <View
      style={[
        styles.tabBar,
        { backgroundColor: themeColors.surface, borderTopColor: themeColors.border, height: buttonHeight + 12 },
      ]}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabBarContent}
      >
        {state.routes
          .filter((route) => route.name !== 'RecordsTab')
          .map((route) => {
            const { options } = descriptors[route.key];
            const isFocused = state.index === state.routes.indexOf(route);

            const onPress = () => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });

              if (!isFocused && !event.defaultPrevented) {
                navigation.navigate(route.name, route.params);
              }
            };

            return (
              <TouchableOpacity
                key={route.key}
                accessibilityRole="button"
                accessibilityState={isFocused ? { selected: true } : {}}
                accessibilityLabel={options.tabBarAccessibilityLabel}
                testID={options.tabBarButtonTestID}
                onPress={onPress}
                style={[
                  styles.tabBarButton,
                  { width: buttonWidth, height: buttonHeight },
                  isFocused && styles.tabBarButtonActive,
                  isFocused && nativeDark && { backgroundColor: '#133831' },
                ]}
                activeOpacity={0.8}
              >
                {options.tabBarIcon?.({
                  focused: isFocused,
                  color: isFocused ? themeColors.primary : themeColors.textSecondary,
                  size: 24,
                })}
              </TouchableOpacity>
            );
          })}
      </ScrollView>
    </View>
  );
};

export const MainTabNavigator = () => {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
      }}
      tabBar={(props) => <ScrollableTabBar {...props} />}
    >
      <Tab.Screen
        name="HomeTab"
        component={HomeScreen}
        options={{
          tabBarIcon: ({ focused }: { focused: boolean }) => <TabIcon icon="home-outline" iconActive="home" focused={focused} label="Trang chủ" />,
        }}
      />
      <Tab.Screen
        name="VitalsTab"
        component={VitalsScreen}
        options={{
          tabBarIcon: ({ focused }: { focused: boolean }) => <TabIcon icon="heart-pulse" iconActive="heart-pulse" focused={focused} label="Sinh hiệu" />,
        }}
      />
      <Tab.Screen
        name="RecordsTab"
        component={MedicalRecordsScreen}
        options={{
          tabBarButton: () => null,
          tabBarIcon: ({ focused }: { focused: boolean }) => <TabIcon icon="folder-outline" iconActive="folder" focused={focused} label="Bệnh án" />,
        }}
      />
      <Tab.Screen
        name="RemindersTab"
        component={RemindersScreen}
        options={{
          tabBarIcon: ({ focused }: { focused: boolean }) => <TabIcon icon="alarm" iconActive="alarm" focused={focused} label="Lịch nhắc" />,
        }}
      />

      <Tab.Screen
        name="AITab"
        component={AIChatScreen}
        options={{
          tabBarIcon: ({ focused }: { focused: boolean }) => <TabIcon icon="robot-outline" iconActive="robot" focused={focused} label="Trợ lý AI" />,
        }}
      />
      <Tab.Screen
        name="ProfileTab"
        component={ProfileScreen}
        options={{
          tabBarIcon: ({ focused }: { focused: boolean }) => <TabIcon icon="account-outline" iconActive="account" focused={focused} label="Cá nhân" />,
        }}
      />
    </Tab.Navigator>
  );
};

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: colors.surface,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    height: 64,
    paddingVertical: spacing.xs,
  },
  tabBarContent: {
    alignItems: 'center',
    flexGrow: 1,
    justifyContent: 'space-evenly',
    paddingHorizontal: spacing.xs,
  },
  tabBarButton: {
    width: 68,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
  },
  tabBarButtonActive: {
    backgroundColor: '#E6F4F1',
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    paddingHorizontal: 4,
    paddingVertical: 3,
    borderRadius: 16,
  },
  tabItemActive: {
    backgroundColor: '#E6F4F1',
    borderWidth: 1,
    borderColor: 'rgba(13, 148, 136, 0.3)',
    shadowColor: '#0D9488',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 2,
  },
  iconText: {
    marginBottom: 2,
  },
  iconTextActive: {
    transform: [{ scale: 1.1 }],
  },
  labelText: {
    ...typography.caption,
    fontSize: 10,
    color: colors.textSecondary,
    textAlign: 'center',
    flexShrink: 1,
  },
  labelTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
});
