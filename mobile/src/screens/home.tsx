import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, IconButton } from '@/components/button';
import { GameCard } from '@/components/game-card';
import { Screen } from '@/components/screen';
import { EmptyState, ErrorBanner, Felt, Loading, SectionTitle } from '@/components/surfaces';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { useAsync } from '@/hooks/use-async';
import { useUnreadCount } from '@/hooks/use-unread-count';
import { myGames } from '@/lib/api';
import { isGameCode, normalizeGameCode } from '@/lib/rules';
import { useAuth } from '@/providers/auth';
import { space } from '@/theme';

export function HomeScreen() {
  const { userId, profile, requireIdentity } = useAuth();
  const unread = useUnreadCount();
  const games = useAsync(myGames, [userId], { enabled: !!userId });
  const [code, setCode] = useState('');

  const live = games.data?.filter((g) => g.status === 'active') ?? [];
  const past = games.data?.filter((g) => g.status !== 'active') ?? [];
  const firstName = profile?.display_name.split(' ')[0];

  const startGame = () => {
    if (requireIdentity('/new-game')) router.push('/new-game');
  };

  const join = () => {
    if (isGameCode(code)) router.push(`/game/${code}`);
  };

  return (
    <Screen
      title={firstName && firstName !== 'Player' ? `Marhaba, ${firstName}` : '400'}
      subtitle="Keep score. Share it live."
      headerRight={userId ? <IconButton icon={unread ? 'bellActive' : 'bell'} label="Notifications" badge={unread} onPress={() => router.push('/notifications')} /> : null}
      refreshing={games.refreshing}
      onRefresh={userId ? games.refresh : undefined}>
      <Felt style={{ gap: space.lg }}>
        <View style={{ gap: 4, maxWidth: '85%' }}>
          <Text variant="title" style={styles.ivory}>New game</Text>
          <Text variant="small" style={styles.dim}>Four players, two teams. Enter bids and results in a few taps, and everyone with the link follows along.</Text>
        </View>
        <Button kind="ivory" size="lg" icon="add" label="Start a game" onPress={startGame} />
      </Felt>

      <SectionTitle>Watch a game</SectionTitle>
      <View style={styles.joinRow}>
        <View style={{ flex: 1 }}>
          <TextField
            placeholder="Enter a 6-letter code"
            value={code}
            onChangeText={(t) => setCode(normalizeGameCode(t))}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={6}
            returnKeyType="go"
            onSubmitEditing={join}
            style={code ? { letterSpacing: 3, fontWeight: '700' } : undefined}
          />
        </View>
        <Button label="Open" disabled={!isGameCode(code)} onPress={join} style={{ height: 50 }} />
      </View>

      {userId && games.error && <View style={{ marginTop: space.lg }}><ErrorBanner message={games.error} onRetry={games.refresh} /></View>}

      {userId && games.loading && <Loading />}

      {live.length > 0 && (
        <>
          <SectionTitle>Live now</SectionTitle>
          <View style={styles.list}>{live.map((g) => <GameCard key={g.id} game={g} />)}</View>
        </>
      )}

      {past.length > 0 && (
        <>
          <SectionTitle>Recent</SectionTitle>
          <View style={styles.list}>{past.map((g) => <GameCard key={g.id} game={g} />)}</View>
        </>
      )}

      {(!userId || (games.data && games.data.length === 0)) && (
        <EmptyState
          icon="cards"
          title="No games yet"
          body="Start your first game. You don’t need an account to begin. Just tell us your name."
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  ivory: { color: '#FBF8EF' },
  dim: { color: 'rgba(251, 248, 239, 0.75)' },
  joinRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  list: { gap: space.md },
});
