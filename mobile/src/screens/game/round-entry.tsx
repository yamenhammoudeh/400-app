import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { Avatar } from '@/components/avatar';
import { Button, tap } from '@/components/button';
import { Icon } from '@/components/icon';
import { Card } from '@/components/surfaces';
import { Text } from '@/components/text';
import { saveRound, setPendingBids } from '@/lib/api';
import { ALLOWED_BIDS, formatPoints, roundPoints, seatScores, winningTeam } from '@/lib/rules';
import { errorMessage } from '@/lib/supabase';
import type { GameSummary } from '@/lib/types';
import { useToast } from '@/providers/toast';
import { radius, space, teamColor, teamSoft, useColors } from '@/theme';

type Step = 'bids' | 'results';

export function RoundEntry({ game, onSaved }: { game: GameSummary; onSaved: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [step, setStep] = useState<Step>('bids');
  const [bids, setBids] = useState<(number | null)[]>(() => game.pending_bids ?? [null, null, null, null]);
  const [made, setMade] = useState<(boolean | null)[]>([null, null, null, null]);
  const [active, setActive] = useState(() => (game.pending_bids ? -1 : 0));
  const [saving, setSaving] = useState(false);
  const roundNo = game.round_count + 1;

  // Start fresh whenever a round is saved (here or on another phone)
  const lastRound = useRef(game.round_count);
  useEffect(() => {
    if (game.round_count !== lastRound.current) {
      lastRound.current = game.round_count;
      setStep('bids');
      setBids([null, null, null, null]);
      setMade([null, null, null, null]);
      setActive(0);
    }
  }, [game.round_count]);

  // Share bids with people following along, without waiting on it
  const shareTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touched = useRef(false);
  useEffect(() => {
    // Opening the screen must not wipe bids another scorekeeper is typing
    if (!touched.current) {
      touched.current = true;
      return;
    }
    if (shareTimer.current) clearTimeout(shareTimer.current);
    shareTimer.current = setTimeout(() => setPendingBids(game.id, bids).catch(() => {}), 400);
    return () => {
      if (shareTimer.current) clearTimeout(shareTimer.current);
    };
  }, [bids, game.id]);

  const allBids = bids.every((b) => b !== null);
  const allResults = made.every((m) => m !== null);
  const total = bids.reduce<number>((sum, b) => sum + (b ?? 0), 0);

  const pickBid = (bid: number) => {
    if (active < 0) return;
    tap(Haptics.ImpactFeedbackStyle.Medium);
    const next = bids.map((b, i) => (i === active ? bid : b));
    setBids(next);
    // Jump to the next player who still needs a bid
    const following = [1, 2, 3].map((d) => (active + d) % 4).find((i) => next[i] === null);
    setActive(following ?? -1);
  };

  const preview = allBids && allResults
    ? seatScores([{ bids: bids as number[], made: made as boolean[] }]).map((d, i) => game.scores[i] + d)
    : null;
  const willWin = preview ? winningTeam(preview, game.target_score) : null;

  const save = async () => {
    setSaving(true);
    try {
      await saveRound(game.id, bids as number[], made as boolean[]);
      if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      toast(willWin ? 'Game over!' : `Round ${roundNo} saved`);
      onSaved();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card style={{ gap: space.md }}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text variant="caption" color="textMuted">Round {roundNo}</Text>
          <Text variant="heading">{step === 'bids' ? 'What did everyone bid?' : 'Who made their bid?'}</Text>
        </View>
        <View style={[styles.total, { backgroundColor: c.cardAlt }]}>
          <Text variant="caption" color="textMuted">Total</Text>
          <Text variant="number" size={20}>{total}</Text>
        </View>
      </View>

      <Animated.View layout={LinearTransition.duration(180)} style={{ gap: space.sm }}>
        {game.players.map((p, i) => {
          const isActive = step === 'bids' && active === i;
          const result = made[i];
          const rowStyle = [
            styles.row,
            { backgroundColor: isActive ? teamSoft(c, p.team) : c.background, borderColor: isActive ? teamColor(c, p.team) : 'transparent' },
          ];
          const person = (
            <>
              <View style={[styles.teamEdge, { backgroundColor: teamColor(c, p.team) }]} />
              <Avatar name={p.name} url={p.avatar_url} color={p.avatar_color ?? teamColor(c, p.team)} size={34} />
              <Text variant="body" weight="700" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>{p.name}</Text>
            </>
          );

          // While bidding the whole row picks the player; afterwards only the result buttons are tappable
          if (step === 'bids') {
            return (
              <Pressable
                key={p.seat}
                accessibilityRole="button"
                accessibilityLabel={`${p.name}, bid ${bids[i] ?? 'not set'}`}
                onPress={() => {
                  tap();
                  setActive(i);
                }}
                style={rowStyle}>
                {person}
                <Text variant="number" size={26} color={bids[i] === null ? 'textMuted' : 'text'}>{bids[i] ?? '–'}</Text>
              </Pressable>
            );
          }
          return (
            <View key={p.seat} style={rowStyle} accessibilityLabel={`${p.name}, bid ${bids[i]}`}>
              {person}
              <View style={styles.resultButtons}>
                <Text variant="number" size={20} style={{ minWidth: 34, textAlign: 'right' }}>{bids[i]}</Text>
                <ResultToggle
                  label="Made"
                  icon="check"
                  selected={result === true}
                  tone={c.positive}
                  onPress={() => setMade(made.map((m, j) => (j === i ? true : m)))}
                />
                <ResultToggle
                  label="Missed"
                  icon="close"
                  selected={result === false}
                  tone={c.negative}
                  onPress={() => setMade(made.map((m, j) => (j === i ? false : m)))}
                />
              </View>
            </View>
          );
        })}
      </Animated.View>

      {step === 'bids' ? (
        <>
          <View style={styles.pad} accessibilityLabel={active >= 0 ? `Choose a bid for ${game.players[active]?.name}` : undefined}>
            {ALLOWED_BIDS.map((bid) => {
              const selected = active >= 0 && bids[active] === bid;
              return (
                <Pressable
                  key={bid}
                  accessibilityRole="button"
                  accessibilityLabel={`Bid ${bid}`}
                  disabled={active < 0}
                  onPress={() => pickBid(bid)}
                  style={({ pressed }) => [
                    styles.bid,
                    { backgroundColor: selected ? c.accent : c.cardAlt, opacity: active < 0 ? 0.4 : 1 },
                    pressed && { transform: [{ scale: 0.94 }] },
                  ]}>
                  <Text variant="number" size={22} style={{ color: selected ? c.accentText : c.text }}>{bid}</Text>
                </Pressable>
              );
            })}
          </View>
          <Button
            label={allBids ? 'Next: results' : `Pick a bid for ${game.players.filter((_, i) => bids[i] === null).map((p) => p.name.split(' ')[0]).join(', ')}`}
            size="lg"
            disabled={!allBids}
            onPress={() => setStep('results')}
          />
        </>
      ) : (
        <Animated.View entering={FadeIn.duration(150)} style={{ gap: space.md }}>
          {preview && (
            <View style={[styles.preview, { backgroundColor: willWin ? c.gold + '33' : c.cardAlt }]}>
              {willWin && <Icon name="trophy" size={18} color={c.gold} />}
              <Text variant="small" weight="700" style={{ flex: 1 }}>
                {willWin
                  ? `This round wins it for ${game.players.filter((p) => p.team === willWin).map((p) => p.name).join(' & ')}`
                  : game.players.map((p, i) => `${p.name.split(' ')[0]} ${formatPoints(roundPoints(bids[i]!, made[i]!))}`).join(' · ')}
              </Text>
            </View>
          )}
          <View style={styles.actions}>
            <Button kind="secondary" label="Back" icon="back" onPress={() => setStep('bids')} style={{ flex: 1 }} />
            {!allResults && (
              <Button kind="secondary" label="All made" icon="check" onPress={() => setMade([true, true, true, true])} style={{ flex: 1.4 }} />
            )}
            {allResults && (
              <Button label={willWin ? 'Save & finish' : 'Save round'} icon="check" loading={saving} onPress={save} style={{ flex: 1.4 }} />
            )}
          </View>
        </Animated.View>
      )}
    </Card>
  );
}

function ResultToggle({ label, icon, selected, tone, onPress }: {
  label: string; icon: 'check' | 'close'; selected: boolean; tone: string; onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={() => {
        tap(Haptics.ImpactFeedbackStyle.Medium);
        onPress();
      }}
      style={({ pressed }) => [
        styles.toggle,
        { backgroundColor: selected ? tone : c.cardAlt },
        pressed && { transform: [{ scale: 0.94 }] },
      ]}>
      <Icon name={icon} size={20} color={selected ? '#fff' : c.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  total: { alignItems: 'center', borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: 4 },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingRight: space.md,
    borderRadius: radius.md, borderWidth: 2, overflow: 'hidden',
  },
  teamEdge: { width: 4, alignSelf: 'stretch' },
  pad: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  bid: { width: '15%', flexGrow: 1, minWidth: 48, height: 54, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  resultButtons: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  toggle: { width: 48, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  preview: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.md, padding: space.md },
  actions: { flexDirection: 'row', gap: space.sm },
});
