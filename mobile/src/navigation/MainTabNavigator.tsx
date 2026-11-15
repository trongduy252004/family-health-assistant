import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { BottomTabBarProps, createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { MainTabParamList } from '../types';
import { HomeScreen } from '../screens/home/HomeScreen';
import { VitalsScreen } from '../screens/vitals/VitalsScreen';
import { MedicalRecordsScreen } from '../screens/records/MedicalRecordsScreen';
import { RemindersScreen } from '../screens/reminders/RemindersScreen';
import { AIChatScreen } from '../screens/ai/AIChatScreen';
import { ProfileScreen } from '../screens/profile/ProfileScreen';
import { colors, typography, spacing } from '../theme';

const Tab = createBottomTabNavigator<MainTabParamList>();

const TabIcon = ({ symbol, focused, label }: { symbol: string; focused: boolean; label: string }) => {
  return (
    <View style={[styles.tabItem, focused && styles.tabItemActive]}>
      <Text style={[styles.iconText, focused && styles.iconTextActive]}>{symbol}</Text>
      <Text
        style={[styles.labelText, focused && styles.labelTextActive]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.65}
      >
        {label}
      </Text>
    </View>
  );
};

const ScrollableTabBar = ({ state, descriptors, navigation }: BottomTabBarProps) => {
  return (
    <View style={styles.tabBar}>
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
                style={[styles.tabBarButton, isFocused && styles.tabBarButtonActive]}
                activeOpacity={0.8}
              >
                {options.tabBarIcon?.({
                  focused: isFocused,
                  color: isFocused ? colors.primary : colors.textSecondary,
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
          tabBarIcon: ({ focused }: { focused: boolean }) => <TabIcon symbol="🏠" focused={focused} label="Trang chủ" />,
        }}
      />
      <Tab.Screen
        name="VitalsTab"
        component={VitalsScreen}
        options={{
          tabBarIcon: ({ focused }: { focused: boolean }) => <TabIcon symbol="❤️" focused={focused} label="Sinh hiệu" />,
        }}
      />
      <Tab.Screen
        name="RecordsTab"
        component={MedicalRecordsScreen}
        options={{
          tabBarButton: () => null,
          tabBarIcon: ({ focused }: { focused: boolean }) => <TabIcon symbol="📁" focused={focused} label="Bệnh án" />,
        }}
      />
      <Tab.Screen
        name="RemindersTab"
        component={RemindersScreen}
        options={{
          tabBarIcon: ({ focused }: { focused: boolean }) => <TabIcon symbol="⏰" focused={focused} label="Lịch nhắc" />,
        }}
      />

      <Tab.Screen
        name="AITab"
        component={AIChatScreen}
        options={{
          tabBarIcon: ({ focused }: { focused: boolean }) => <TabIcon symbol="🤖" focused={focused} label="Trợ lý AI" />,
        }}
      />
      <Tab.Screen
        name="ProfileTab"
        component={ProfileScreen}
        options={{
          tabBarIcon: ({ focused }: { focused: boolean }) => <TabIcon symbol="👤" focused={focused} label="Cá nhân" />,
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
    fontSize: 18,
    marginBottom: 2,
    opacity: 0.6,
  },
  iconTextActive: {
    opacity: 1,
    transform: [{ scale: 1.15 }],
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
