import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { GameCard } from '@/components/game-card';
import { Screen } from '@/components/screen';
import { Chip, EmptyState, ErrorBanner, Loading } from '@/components/surfaces';
import { useAsync } from '@/hooks/use-async';
import { feed } from '@/lib/api';
import { useAuth } from '@/providers/auth';
import { space } from '@/theme';

export function FeedScreen() {
  const { userId } = useAuth();
  const [scope, setScope] = useState<'following' | 'everyone'>(userId ? 'following' : 'everyone');
  const effective = userId ? scope : 'everyone';
  const games = useAsync(() => feed(effective), [effective, userId]);

  return (
    <Screen title="Feed" subtitle="Games from the people you follow" refreshing={games.refreshing} onRefresh={games.refresh}>
      <View style={{ flexDirection: 'row', gap: space.sm, marginBottom: space.lg }}>
        {userId && <Chip label="Following" selected={effective === 'following'} onPress={() => setScope('following')} />}
        <Chip label="Everyone" selected={effective === 'everyone'} onPress={() => setScope('everyone')} />
      </View>
      {games.error && <ErrorBanner message={games.error} onRetry={games.refresh} />}
      {games.loading ? <Loading /> : games.data?.length ? (
        <View style={{ gap: space.md }}>{games.data.map((g) => <GameCard key={g.id} game={g} />)}</View>
      ) : effective === 'following' ? (
        <EmptyState
          icon="people"
          title="Your feed is empty"
          body="Follow players to see their games here, live and finished."
          action={{ label: 'Find players', onPress: () => router.push('/players') }}
        />
      ) : (
        <EmptyState icon="cards" title="No public games yet" body="Games that people share publicly show up here." />
      )}
    </Screen>
  );
}
