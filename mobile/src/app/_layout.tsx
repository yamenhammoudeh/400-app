import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { useNotificationRouting, usePushRegistration } from '@/lib/push';
import { AuthProvider, useAuth } from '@/providers/auth';
import { ToastProvider } from '@/providers/toast';
import { useColors } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const scheme = useColorScheme();
  const c = useColors();
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, background: c.background, card: c.background, text: c.text, primary: c.accent, border: c.border } }}>
      <AuthProvider>
        <ToastProvider>
          <StatusBar style="auto" />
          <AppStack />
        </ToastProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

function AppStack() {
  const c = useColors();
  const { ready, userId } = useAuth();
  usePushRegistration(userId);
  useNotificationRouting();

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: c.background },
        headerTintColor: c.text,
        headerTitleStyle: { fontWeight: '700' },
        headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: c.background },
      }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: '400' }} />
      <Stack.Screen name="game/[code]" options={{ title: 'Game' }} />
      <Stack.Screen name="u/[username]" options={{ title: '' }} />
      <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
      <Stack.Screen name="new-game" options={{ title: 'New game', presentation: 'modal' }} />
      <Stack.Screen name="edit-profile" options={{ title: 'Edit profile', presentation: 'modal' }} />
      <Stack.Screen name="welcome" options={{ title: '', presentation: 'modal' }} />
    </Stack>
  );
}
