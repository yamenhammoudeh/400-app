import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { savePushToken } from '@/lib/api';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export type PushResult = 'enabled' | 'denied' | 'unavailable';

/**
 * Asks for permission (only when `ask` is true) and stores this device's push token.
 * Push needs a real device and an EAS project id (run `npx eas-cli init`).
 */
export async function registerForPush(userId: string, { ask }: { ask: boolean }): Promise<PushResult> {
  if (Platform.OS === 'web' || !Device.isDevice) return 'unavailable';

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Games',
      // eslint-disable-next-line import/namespace -- exported enum the import plugin can't trace
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 120, 200],
    });
  }

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted' && ask) status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return 'denied';

  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return 'unavailable';
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await savePushToken(userId, token, Platform.OS as 'ios' | 'android');
    return 'enabled';
  } catch {
    return 'unavailable';
  }
}

export async function pushPermission(): Promise<'granted' | 'denied' | 'undetermined' | 'unavailable'> {
  if (Platform.OS === 'web' || !Device.isDevice) return 'unavailable';
  return (await Notifications.getPermissionsAsync()).status as 'granted' | 'denied' | 'undetermined';
}

/** Opens the right screen when someone taps a notification, including the one that launched the app. */
export function useNotificationRouting() {
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const open = (response: Notifications.NotificationResponse | null) => {
      const url = response?.notification.request.content.data?.url;
      if (typeof url === 'string' && url.startsWith('/')) router.push(url as never);
    };
    const last = Notifications.getLastNotificationResponse();
    if (last) open(last);
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, []);
}

/** Keeps the stored token fresh for people who already allowed notifications. */
export function usePushRegistration(userId: string | null) {
  useEffect(() => {
    if (userId) registerForPush(userId, { ask: false }).catch(() => {});
  }, [userId]);
}
