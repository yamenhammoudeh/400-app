import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Icon } from '@/components/icon';
import { Card } from '@/components/surfaces';
import { Text } from '@/components/text';
import { timeAgo } from '@/lib/format';
import type { GameSummary } from '@/lib/types';
import { radius, space, teamColor, useColors } from '@/theme';

/** One game in a list: both teams with their scores, who won, and how people reacted. */
export function GameCard({ game }: { game: GameSummary }) {
  const c = useColors();
  const live = game.status === 'active';

  return (
    <Card onPress={() => router.push(`/game/${game.code}`)} style={{ gap: space.md }}>
      <View style={styles.top}>
        {live ? (
          <View style={[styles.status, { backgroundColor: c.team2Soft }]}>
            <View style={[styles.dot, { backgroundColor: c.negative }]} />
            <Text variant="caption" style={{ color: c.negative }}>Live · round {game.round_count + 1}</Text>
          </View>
        ) : game.status === 'finished' ? (
          <View style={[styles.status, { backgroundColor: c.cardAlt }]}>
            <Icon name="trophy" size={13} color={c.gold} />
            <Text variant="caption" color="textMuted">{game.round_count} rounds</Text>
          </View>
        ) : (
          <View style={[styles.status, { backgroundColor: c.cardAlt }]}>
            <Text variant="caption" color="textMuted">Stopped</Text>
          </View>
        )}
        <Text variant="small" color="textMuted" numberOfLines={1} style={{ flex: 1, textAlign: 'right' }}>
          {game.title ? `${game.title} · ` : ''}{timeAgo(game.updated_at)}
        </Text>
      </View>

      {([1, 2] as const).map((team) => {
        const seats = game.players.filter((p) => p.team === team);
        const won = game.winning_team === team;
        return (
          <View key={team} style={styles.teamRow}>
            <View style={[styles.teamBar, { backgroundColor: teamColor(c, team) }]} />
            <View style={styles.avatars}>
              {seats.map((p, i) => (
                <View key={p.seat} style={{ marginLeft: i ? -10 : 0 }}>
                  <Avatar name={p.name} url={p.avatar_url} color={p.avatar_color ?? teamColor(c, team)} size={30} ring={c.card} />
                </View>
              ))}
            </View>
            <Text variant="body" weight={won ? '800' : '600'} numberOfLines={1} style={{ flex: 1 }}>
              {seats.map((p) => p.name).join(' & ')}
            </Text>
            {won && <Icon name="trophy" size={16} color={c.gold} />}
            <Text variant="number" size={18} color={won ? 'text' : 'textMuted'}>
              {seats.map((p) => game.scores[p.seat - 1]).join(' / ')}
            </Text>
          </View>
        );
      })}

      {(game.like_count > 0 || game.comment_count > 0) && (
        <View style={styles.reactions}>
          {game.like_count > 0 && (
            <View style={styles.reaction}>
              <Icon name={game.liked_by_me ? 'heartFill' : 'heart'} size={15} color={game.liked_by_me ? c.negative : c.textMuted} />
              <Text variant="small" color="textMuted">{game.like_count}</Text>
            </View>
          )}
          {game.comment_count > 0 && (
            <View style={styles.reaction}>
              <Icon name="comment" size={15} color={c.textMuted} />
              <Text variant="small" color="textMuted">{game.comment_count}</Text>
            </View>
          )}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.sm, height: 24, borderRadius: radius.pill },
  dot: { width: 7, height: 7, borderRadius: 4 },
  teamRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  teamBar: { width: 4, height: 30, borderRadius: 2 },
  avatars: { flexDirection: 'row' },
  reactions: { flexDirection: 'row', gap: space.lg },
  reaction: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
