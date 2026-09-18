import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { MainTabParamList } from '../types';
import { HomeScreen } from '../screens/home/HomeScreen';
import { VitalsScreen } from '../screens/vitals/VitalsScreen';
import { MedicalRecordsScreen } from '../screens/records/MedicalRecordsScreen';
import { RemindersScreen } from '../screens/reminders/RemindersScreen';
import { ExpensesScreen } from '../screens/expenses/ExpensesScreen';
import { AIChatScreen } from '../screens/ai/AIChatScreen';
import { ProfileScreen } from '../screens/profile/ProfileScreen';
import { colors, typography, spacing } from '../theme';

const Tab = createBottomTabNavigator<MainTabParamList>();

const TabIcon = ({ symbol, focused, label }: { symbol: string; focused: boolean; label: string }) => {
  return (
    <View style={styles.tabItem}>
      <Text style={[styles.iconText, focused && styles.iconTextActive]}>{symbol}</Text>
      <Text style={[styles.labelText, focused && styles.labelTextActive]}>{label}</Text>
    </View>
  );
};

export const MainTabNavigator = () => {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        tabBarStyle: styles.tabBar,
      }}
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
        name="ExpensesTab"
        component={ExpensesScreen}
        options={{
          tabBarIcon: ({ focused }: { focused: boolean }) => <TabIcon symbol="💳" focused={focused} label="Chi phí" />,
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
    paddingBottom: spacing.xs,
    paddingTop: spacing.xs,
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: {
    fontSize: 18,
    marginBottom: 2,
    opacity: 0.6,
  },
  iconTextActive: {
    opacity: 1,
    transform: [{ scale: 1.1 }],
  },
  labelText: {
    ...typography.caption,
    fontSize: 10,
    color: colors.textSecondary,
  },
  labelTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
});
