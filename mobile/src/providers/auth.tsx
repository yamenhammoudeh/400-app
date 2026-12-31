import type { Session } from '@supabase/supabase-js';
import { router } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { getProfile } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/lib/types';

type EmailMode = 'save' | 'sign-in';

type AuthContextValue = {
  ready: boolean;
  session: Session | null;
  userId: string | null;
  profile: Profile | null;
  isGuest: boolean;
  refreshProfile: () => Promise<void>;
  startAsGuest: (displayName: string) => Promise<void>;
  /** 'sent' when a code is on its way; 'done' when the project applied the email without one. */
  requestEmailCode: (email: string, mode: EmailMode) => Promise<'sent' | 'done'>;
  verifyEmailCode: (email: string, code: string, mode: EmailMode) => Promise<void>;
  signOut: () => Promise<void>;
  /** Returns true when someone is signed in; otherwise opens the welcome sheet, then `next` (if given). */
  requireIdentity: (next?: string) => boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  // Remember whose profile was loaded so a previous user's never shows after switching
  const [loaded, setLoaded] = useState<{ id: string; profile: Profile | null } | null>(null);
  const userId = session?.user.id ?? null;
  const profile = loaded && loaded.id === userId ? loaded.profile : null;

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => sub.subscription.unsubscribe();
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!userId) return;
    const next = await getProfile(userId);
    setLoaded({ id: userId, profile: next });
  }, [userId]);

  const isAnonymous = session?.user.is_anonymous;
  useEffect(() => {
    if (!userId) return;
    getProfile(userId).then((next) => setLoaded({ id: userId, profile: next }), () => {});
  }, [userId, isAnonymous]);

  const value = useMemo<AuthContextValue>(() => ({
    ready,
    session,
    userId,
    profile,
    isGuest: session?.user.is_anonymous ?? false,
    refreshProfile,
    async startAsGuest(displayName) {
      const { error } = await supabase.auth.signInAnonymously({ options: { data: { display_name: displayName.trim() } } });
      if (error) throw error;
    },
    async requestEmailCode(email, mode) {
      const address = email.trim().toLowerCase();
      // A guest keeps their games and stats by adding an email to the same account
      if (mode === 'save' && session?.user.is_anonymous) {
        const { data, error } = await supabase.auth.updateUser({ email: address });
        if (error) throw error;
        if (data.user?.email === address) {
          await supabase.auth.refreshSession();
          return 'done';
        }
        return 'sent';
      }
      const { error } = await supabase.auth.signInWithOtp({ email: address, options: { shouldCreateUser: true } });
      if (error) throw error;
      return 'sent';
    },
    async verifyEmailCode(email, code, mode) {
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token: code.trim(),
        type: mode === 'save' && session?.user.is_anonymous ? 'email_change' : 'email',
      });
      if (error) throw error;
      await supabase.auth.refreshSession();
    },
    async signOut() {
      await supabase.auth.signOut();
      setLoaded(null);
    },
    requireIdentity(next) {
      if (session) return true;
      router.push({ pathname: '/welcome', params: next ? { next } : {} });
      return false;
    },
  }), [ready, session, userId, profile, refreshProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
