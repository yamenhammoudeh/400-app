import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

if (!url || !key) {
  throw new Error('Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_KEY (see mobile/.env.example).');
}

export const supabase = createClient(url, key, {
  auth: {
    // During static rendering on web there is no window, so nothing to persist
    storage: Platform.OS === 'web' && typeof window === 'undefined' ? undefined : AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Only refresh tokens while the app is in the foreground
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** Turns a Supabase/Postgres error into a sentence people can act on. */
export function errorMessage(error: unknown): string {
  if (!error) return 'Something went wrong. Try again.';
  const message = typeof error === 'object' && 'message' in error ? String((error as { message: unknown }).message) : String(error);
  if (/Failed to fetch|Network request failed|fetch failed/i.test(message)) {
    return 'No connection. Check your internet and try again.';
  }
  if (/duplicate key.*username/i.test(message)) return 'That username is taken. Try another one.';
  if (/profiles_username_check/i.test(message)) return 'Usernames are 3–20 letters, numbers or underscores.';
  if (/row-level security|permission denied/i.test(message)) return 'You can’t change this game.';
  if (/Token has expired or is invalid/i.test(message)) return 'That code is wrong or expired. Request a new one.';
  return message;
}
