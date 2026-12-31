import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { Avatar } from '@/components/avatar';
import { Icon } from '@/components/icon';
import { Felt } from '@/components/surfaces';
import { Text } from '@/components/text';
import { teamProgress } from '@/lib/rules';
import type { GameSummary } from '@/lib/types';
import { radius, space, teamColor, useColors } from '@/theme';

export function Scoreboard({ game }: { game: GameSummary }) {
  const c = useColors();
  const live = game.status === 'active';

  return (
    <Felt style={{ gap: space.lg }}>
      <View style={styles.top}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="caption" style={styles.dim}>
            {live ? `Round ${game.round_count + 1}` : game.status === 'finished' ? `${game.round_count} rounds` : 'Stopped'} · first to {game.target_score}
          </Text>
          <Text variant="title" numberOfLines={1} style={styles.ivory}>{game.title || `Game ${game.code}`}</Text>
        </View>
        {live ? <LivePill /> : game.winning_team ? (
          <View style={[styles.pill, { backgroundColor: c.gold }]}>
            <Icon name="trophy" size={14} color="#3A2A00" />
            <Text variant="caption" style={{ color: '#3A2A00' }}>Final</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.teams}>
        {([1, 2] as const).map((team) => <TeamPanel key={team} game={game} team={team} />)}
      </View>

      {game.pending_bids && live && (
        <View style={styles.pending} accessibilityLabel="Bids for the round in progress">
          <Text variant="caption" style={styles.dim}>Bidding now</Text>
          <View style={styles.pendingRow}>
            {game.players.map((p) => (
              <View key={p.seat} style={styles.pendingItem}>
                <Text variant="small" numberOfLines={1} style={styles.dim}>{p.name.split(' ')[0]}</Text>
                <Text variant="number" size={20} style={styles.ivory}>{game.pending_bids![p.seat - 1]}</Text>
              </View>
            ))}
            <View style={[styles.pendingItem, { borderLeftWidth: 1, borderColor: 'rgba(255,255,255,0.15)', paddingLeft: space.md }]}>
              <Text variant="small" style={styles.dim}>Total</Text>
              <Text variant="number" size={20} style={styles.ivory}>{game.pending_bids.reduce((a, b) => a + b, 0)}</Text>
            </View>
          </View>
        </View>
      )}
    </Felt>
  );
}

function TeamPanel({ game, team }: { game: GameSummary; team: 1 | 2 }) {
  const c = useColors();
  const seats = game.players.filter((p) => p.team === team);
  const won = game.winning_team === team;
  const lost = game.winning_team !== null && !won;
  const progress = teamProgress(game.scores, team, game.target_score);

  return (
    <View
      style={[styles.panel, won && { borderColor: c.gold, borderWidth: 2 }, lost && { opacity: 0.7 }]}
      accessibilityLabel={`Team ${team}: ${seats.map((p) => `${p.name} ${game.scores[p.seat - 1]}`).join(', ')}${won ? ', winners' : ''}`}>
      <View style={styles.panelHead}>
        <View style={[styles.teamDot, { backgroundColor: teamColor(c, team) }]} />
        <Text variant="caption" style={{ color: '#4A5A52', flex: 1 }}>{team === 1 ? 'Team blue' : 'Team red'}</Text>
        {won && <Icon name="trophy" size={16} color={c.gold} />}
      </View>
      {seats.map((p) => (
        <View key={p.seat} style={styles.seat}>
          <Avatar name={p.name} url={p.avatar_url} color={p.avatar_color ?? teamColor(c, team)} size={26} />
          <Text variant="small" weight="700" numberOfLines={1} style={styles.seatName}>{p.name.split(' ')[0]}</Text>
          <Score value={game.scores[p.seat - 1]} />
        </View>
      ))}
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: won ? c.gold : teamColor(c, team) }]} />
      </View>
    </View>
  );
}

/** Pops a little whenever the number changes, so a new round is noticeable across the table. */
function Score({ value }: { value: number }) {
  const scale = useSharedValue(1);
  useEffect(() => {
    scale.value = withSequence(withTiming(1.25, { duration: 120 }), withSpring(1));
  }, [value, scale]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View style={style}>
      <Text variant="number" size={value <= -10 || value >= 100 ? 24 : 28} style={{ color: value < 0 ? '#C2283B' : '#0F1A15' }}>{value}</Text>
    </Animated.View>
  );
}

function LivePill() {
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.value = withRepeat(withSequence(withTiming(0.25, { duration: 700 }), withTiming(1, { duration: 700 })), -1);
  }, [opacity]);
  const dot = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <View style={[styles.pill, { backgroundColor: 'rgba(255,255,255,0.14)' }]} accessibilityLabel="Live">
      <Animated.View style={[styles.liveDot, dot]} />
      <Text variant="caption" style={styles.ivory}>Live</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  ivory: { color: '#FBF8EF' },
  dim: { color: 'rgba(251, 248, 239, 0.7)' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.md, height: 28, borderRadius: radius.pill },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF5A6E' },
  teams: { flexDirection: 'row', gap: space.sm },
  panel: {
    flex: 1, minWidth: 0, backgroundColor: '#FBF8EF', borderRadius: radius.lg, paddingVertical: space.md, paddingHorizontal: 12, gap: space.sm,
    borderWidth: 2, borderColor: 'transparent',
  },
  panelHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  teamDot: { width: 10, height: 10, borderRadius: 5 },
  seat: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  seatName: { flex: 1, minWidth: 0, color: '#1D2A24' },
  track: { height: 6, borderRadius: 3, backgroundColor: '#E3E0D4', overflow: 'hidden', marginTop: 2 },
  fill: { height: 6, borderRadius: 3 },
  pending: { gap: 6 },
  pendingRow: { flexDirection: 'row', gap: space.md },
  pendingItem: { flex: 1, minWidth: 0 },
});
