import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { Screen } from '@/components/screen';
import { Felt } from '@/components/surfaces';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { errorMessage } from '@/lib/supabase';
import { useAuth } from '@/providers/auth';
import { useToast } from '@/providers/toast';
import { space, useColors } from '@/theme';

type Mode = 'start' | 'save' | 'sign-in';

/** One sheet for every way in: play now as a guest, save a guest profile, or sign in by email code. */
export function WelcomeScreen({ initialMode, next }: { initialMode?: Mode; next?: string }) {
  const c = useColors();
  const toast = useToast();
  const { startAsGuest, requestEmailCode, verifyEmailCode, isGuest, session } = useAuth();
  const [mode, setMode] = useState<Mode>(initialMode ?? (session && isGuest ? 'save' : 'start'));
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const finish = () => {
    if (next) router.replace(next as never);
    else if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const validEmail = /^\S+@\S+\.\S+$/.test(email.trim());
  const emailMode = mode === 'save' ? 'save' : 'sign-in';

  const sendCode = async () => {
    if (await requestEmailCode(email, emailMode) === 'done') {
      toast('Profile saved');
      finish();
    } else {
      setCodeSent(true);
    }
  };

  if (mode === 'start') {
    return (
      <Screen safeTop={false}>
        <Felt style={{ gap: space.sm, marginBottom: space.xl }}>
          <Text variant="hero" style={{ color: '#FBF8EF' }}>Ahlan!</Text>
          <Text variant="body" style={{ color: 'rgba(251,248,239,0.85)' }}>
            Start scoring right away. You can save your profile with an email whenever you like.
          </Text>
        </Felt>
        <View style={{ gap: space.lg }}>
          <TextField
            label="What should we call you?"
            placeholder="Your name"
            value={name}
            onChangeText={setName}
            autoFocus
            autoCapitalize="words"
            maxLength={40}
            returnKeyType="go"
            onSubmitEditing={() => name.trim() && run(async () => { await startAsGuest(name); finish(); })}
            error={error}
          />
          <Button
            label="Start playing"
            size="lg"
            disabled={!name.trim()}
            loading={busy}
            onPress={() => run(async () => {
              await startAsGuest(name);
              finish();
            })}
          />
          <View style={styles.divider}>
            <View style={[styles.line, { backgroundColor: c.border }]} />
            <Text variant="small" color="textMuted">or</Text>
            <View style={[styles.line, { backgroundColor: c.border }]} />
          </View>
          <Button kind="secondary" icon="mail" label="I already have an account" onPress={() => setMode('sign-in')} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen safeTop={false}>
      <View style={{ gap: space.sm, marginBottom: space.xl }}>
        <View style={[styles.badge, { backgroundColor: c.cardAlt }]}>
          <Icon name={mode === 'save' ? 'stars' : 'mail'} size={26} color={c.accent} />
        </View>
        <Text variant="title">{mode === 'save' ? 'Save your profile' : 'Sign in'}</Text>
        <Text variant="body" color="textMuted">
          {codeSent
            ? `We sent a 6-digit code to ${email.trim()}. It can take a minute to arrive.`
            : mode === 'save'
              ? 'Add your email to keep your games, stats and followers, and to sign in on other phones.'
              : 'Enter your email and we’ll send you a code. No password needed.'}
        </Text>
      </View>

      {!codeSent ? (
        <View style={{ gap: space.lg }}>
          <TextField
            label="Email"
            placeholder="you@example.com"
            value={email}
            onChangeText={setEmail}
            autoFocus
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            returnKeyType="send"
            error={error}
            onSubmitEditing={() => validEmail && run(sendCode)}
          />
          <Button
            label="Send code"
            size="lg"
            disabled={!validEmail}
            loading={busy}
            onPress={() => run(sendCode)}
          />
          {mode === 'sign-in' && !session && (
            <Button kind="ghost" label="Play as a guest instead" onPress={() => setMode('start')} />
          )}
          {mode === 'sign-in' && session && isGuest && (
            <Text variant="small" color="textMuted">
              Signing in to another account leaves this guest profile. To keep its games, save it instead.
            </Text>
          )}
        </View>
      ) : (
        <View style={{ gap: space.lg }}>
          <TextField
            label="Code"
            placeholder="123456"
            value={code}
            onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
            autoFocus
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            maxLength={6}
            error={error}
            style={{ letterSpacing: 8, fontSize: 24, fontWeight: '800' }}
          />
          <Button
            label={mode === 'save' ? 'Save profile' : 'Sign in'}
            size="lg"
            disabled={code.length !== 6}
            loading={busy}
            onPress={() => run(async () => {
              await verifyEmailCode(email, code, emailMode);
              toast(mode === 'save' ? 'Profile saved' : 'Signed in');
              finish();
            })}
          />
          <Button kind="ghost" label="Use a different email" onPress={() => {
            setCodeSent(false);
            setCode('');
            setError(null);
          }} />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  divider: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  line: { flex: 1, height: StyleSheet.hairlineWidth },
  badge: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
});
