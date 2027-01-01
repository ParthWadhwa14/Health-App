import React, { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { HealthProvider } from './src/context/HealthContext';
import { HomeScreen } from './src/screens/HomeScreen';
import { FitnessPlanScreen } from './src/screens/FitnessPlanScreen';
import { CalorieCountScreen } from './src/screens/CalorieCountScreen';
import { DailyAnalysisScreen } from './src/screens/DailyAnalysisScreen';
import { BodyMonitorScreen } from './src/screens/BodyMonitorScreen';
import { FitnessCoachScreen } from './src/screens/FitnessCoachScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { colors } from './src/theme';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const AppTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: colors.bg,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
    primary: colors.teal,
  },
};

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          height: 68,
          paddingBottom: 10,
          paddingTop: 8,
        },
        tabBarActiveTintColor: colors.teal,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
        },
        tabBarIcon: ({ color, focused }) => {
          let icon: any = 'home-outline';
          if (route.name === 'Home') icon = focused ? 'home' : 'home-outline';
          else if (route.name === 'Calories')
            icon = focused ? 'nutrition' : 'nutrition-outline';
          else if (route.name === 'Activity')
            icon = focused ? 'footsteps' : 'footsteps-outline';
          else if (route.name === 'Monitor')
            icon = focused ? 'calendar' : 'calendar-outline';
          else if (route.name === 'Coach')
            icon = focused ? 'sparkles' : 'sparkles-outline';
          return <Ionicons name={icon} size={22} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen
        name="Calories"
        component={CalorieCountScreen}
        options={{ tabBarLabel: 'Nutrition' }}
      />
      <Tab.Screen
        name="Activity"
        component={DailyAnalysisScreen}
        options={{ tabBarLabel: 'Activity' }}
      />
      <Tab.Screen
        name="Monitor"
        component={BodyMonitorScreen}
        options={{ tabBarLabel: 'Monitor' }}
      />
      <Tab.Screen name="Coach" component={FitnessCoachScreen} />
    </Tab.Navigator>
  );
}

const FAVICON_ASSET = require('./assets/favicon.png');

export default function App() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    document.title = 'Health App — Personal Fitness & Nutrition';
    const href =
      typeof FAVICON_ASSET === 'string'
        ? FAVICON_ASSET
        : FAVICON_ASSET?.uri || FAVICON_ASSET?.default || '';
    if (!href) return;
    let link = document.querySelector<HTMLLinkElement>("link[rel*='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.type = 'image/png';
    link.href = href;
  }, []);

  const content = (
    <SafeAreaProvider>
      <HealthProvider>
        <NavigationContainer theme={AppTheme}>
          <StatusBar style="dark" />
          <Stack.Navigator
            screenOptions={{
              headerStyle: { backgroundColor: colors.bg },
              headerShadowVisible: false,
              headerTintColor: colors.text,
              headerTitleStyle: { fontWeight: '800', fontSize: 18 },
              contentStyle: { backgroundColor: colors.bg },
            }}
          >
            <Stack.Screen
              name="MainTabs"
              component={MainTabs}
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="Plan"
              component={FitnessPlanScreen}
              options={{ title: 'My Fitness Plan' }}
            />
            <Stack.Screen
              name="Settings"
              component={SettingsScreen}
              options={{ title: 'Profile & AI Keys' }}
            />
          </Stack.Navigator>
        </NavigationContainer>
      </HealthProvider>
    </SafeAreaProvider>
  );

  if (Platform.OS === 'web') {
    return (
      <View style={styles.webBackdrop}>
        <View style={styles.webPhoneFrame}>{content}</View>
      </View>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  webBackdrop: {
    flex: 1,
    backgroundColor: '#E8EFEA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  webPhoneFrame: {
    flex: 1,
    width: '100%',
    maxWidth: 430,
    backgroundColor: colors.bg,
    overflow: 'hidden',
    ...(Platform.OS === 'web'
      ? ({ boxShadow: '0 24px 70px rgba(22, 26, 29, 0.14)' } as any)
      : {}),
  },
});
