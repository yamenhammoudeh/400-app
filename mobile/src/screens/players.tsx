import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { FollowButton } from '@/components/follow-button';
import { Icon } from '@/components/icon';
import { Screen } from '@/components/screen';
import { Card, EmptyState, ErrorBanner, Loading, SectionTitle } from '@/components/surfaces';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { useAsync } from '@/hooks/use-async';
import { followingIds, leaderboard, searchPeople } from '@/lib/api';
import { percent } from '@/lib/format';
import type { Profile } from '@/lib/types';
import { useAuth } from '@/providers/auth';
import { radius, space, useColors } from '@/theme';

const MEDALS = ['#E8A923', '#A7B1B8', '#C27A48'];

export function PlayersScreen() {
  const c = useColors();
  const { userId } = useAuth();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<{ query: string; people: Profile[] } | null>(null);
  const q = query.trim();
  const results = q.length >= 2 && found?.query === q ? found.people : null;
  const [followed, setFollowed] = useState<Set<string>>(new Set());
  const board = useAsync(leaderboard, []);

  useEffect(() => {
    if (userId) followingIds(userId).then((ids) => setFollowed(new Set(ids))).catch(() => {});
  }, [userId]);

  useEffect(() => {
    if (q.length < 2) return;
    const t = setTimeout(() => searchPeople(q).then(
      (people) => setFound({ query: q, people }),
      () => setFound({ query: q, people: [] }),
    ), 250);
    return () => clearTimeout(t);
  }, [q]);

  const toggle = (id: string, on: boolean) => setFollowed((s) => {
    const next = new Set(s);
    if (on) next.add(id);
    else next.delete(id);
    return next;
  });

  const open = (username: string | null) => username && router.push(`/u/${username}`);

  return (
    <Screen title="Players" subtitle="Find friends and see who wins the most" refreshing={board.refreshing} onRefresh={board.refresh}>
      <TextField
        placeholder="Search by name or @username"
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        autoCorrect={false}
        left={<Icon name="search" size={20} color={c.textMuted} />}
      />

      {results && (
        <>
          <SectionTitle>Search results</SectionTitle>
          {results.length === 0 ? (
            <Text variant="small" color="textMuted">No players match “{query}”.</Text>
          ) : (
            <Card style={{ padding: 0 }}>
              {results.map((p, i) => (
                <Pressable key={p.id} onPress={() => open(p.username)} style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border }]}>
                  <Avatar name={p.display_name} url={p.avatar_url} color={p.avatar_color} size={42} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text variant="body" weight="700" numberOfLines={1}>{p.display_name}</Text>
                    <Text variant="small" color="textMuted" numberOfLines={1}>{p.username ? `@${p.username}` : ''}{p.city ? ` · ${p.city}` : ''}</Text>
                  </View>
                  <FollowButton userId={p.id} following={followed.has(p.id)} onChange={(on) => toggle(p.id, on)} />
                </Pressable>
              ))}
            </Card>
          )}
        </>
      )}

      <SectionTitle>Leaderboard</SectionTitle>
      {board.error && <ErrorBanner message={board.error} onRetry={board.refresh} />}
      {board.loading ? <Loading /> : board.data?.length ? (
        <Card style={{ padding: 0 }}>
          {board.data.map((row, i) => (
            <Pressable key={row.user_id} onPress={() => open(row.username)}
              style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border }]}>
              <View style={[styles.rank, { backgroundColor: i < 3 ? MEDALS[i] : c.cardAlt }]}>
                <Text variant="number" size={14} style={{ color: i < 3 ? '#fff' : c.textMuted }}>{i + 1}</Text>
              </View>
              <Avatar name={row.display_name} url={row.avatar_url} color={row.avatar_color} size={40} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text variant="body" weight="700" numberOfLines={1}>{row.display_name}</Text>
                <Text variant="small" color="textMuted">
                  {row.games_played} {row.games_played === 1 ? 'game' : 'games'} · {percent(row.wins, row.games_played)} won
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text variant="number" size={22}>{row.wins}</Text>
                <Text variant="caption" color="textMuted">wins</Text>
              </View>
            </Pressable>
          ))}
        </Card>
      ) : (
        <EmptyState icon="leaderboard" title="No rankings yet" body="Finish a game with registered players and they will show up here." />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, minHeight: 64 },
  rank: { width: 28, height: 28, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
