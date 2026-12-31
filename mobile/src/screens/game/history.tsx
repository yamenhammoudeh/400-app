import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/surfaces';
import { Text } from '@/components/text';
import { undoRound } from '@/lib/api';
import { formatPoints, roundPoints, runningTotals } from '@/lib/rules';
import { errorMessage } from '@/lib/supabase';
import type { GameSummary, RoundRow } from '@/lib/types';
import { useToast } from '@/providers/toast';
import { radius, space, teamColor, useColors } from '@/theme';

export function History({ game, rounds, canEdit, onChanged }: {
  game: GameSummary; rounds: RoundRow[]; canEdit: boolean; onChanged: () => void;
}) {
  const c = useColors();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const totals = runningTotals(rounds);
  const last = rounds[rounds.length - 1];

  useEffect(() => {
    if (!confirming) return;
    const t = setTimeout(() => setConfirming(false), 4000);
    return () => clearTimeout(t);
  }, [confirming]);

  if (!rounds.length) {
    return (
      <Card>
        <Text variant="small" color="textMuted" align="center">Rounds show up here as soon as they are saved.</Text>
      </Card>
    );
  }

  const undo = async () => {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setBusy(true);
    try {
      await undoRound(last.id);
      toast(`Round ${last.round_no} removed`);
      onChanged();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <Card style={{ padding: 0, overflow: 'hidden' }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
        <View style={{ flex: 1, minWidth: 360 }}>
          <View style={[styles.row, styles.headRow, { borderColor: c.border }]}>
            <Text variant="caption" color="textMuted" style={styles.roundCol}>#</Text>
            {game.players.map((p) => (
              <View key={p.seat} style={styles.cell}>
                <View style={[styles.teamLine, { backgroundColor: teamColor(c, p.team) }]} />
                <Text variant="small" weight="700" numberOfLines={1}>{p.name.split(' ')[0]}</Text>
              </View>
            ))}
          </View>

          {rounds.map((r, idx) => (
            <View key={r.id} style={[styles.row, { borderColor: c.border }, idx === rounds.length - 1 && { backgroundColor: c.cardAlt }]}>
              <Text variant="small" color="textMuted" style={styles.roundCol}>{r.round_no}</Text>
              {r.bids.map((bid, i) => {
                const pts = roundPoints(bid, r.made[i]);
                return (
                  <View key={i} style={styles.cell} accessibilityLabel={`${game.players[i]?.name} bid ${bid}, ${r.made[i] ? 'made' : 'missed'}`}>
                    <Text variant="number" size={16} style={{ color: pts >= 0 ? c.positive : c.negative }}>{formatPoints(pts)}</Text>
                    <Text variant="small" color="textMuted" style={styles.runningTotal}>{totals[idx][i]}</Text>
                  </View>
                );
              })}
            </View>
          ))}

          <View style={[styles.row, styles.totalRow]}>
            <Text variant="caption" color="textMuted" style={styles.roundCol}>Σ</Text>
            {game.scores.map((s, i) => (
              <View key={i} style={styles.cell}>
                <Text variant="number" size={20} style={{ color: s < 0 ? c.negative : c.text }}>{s}</Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>

      {canEdit && (
        <View style={[styles.footer, { borderColor: c.border }]}>
          <Text variant="small" color="textMuted" style={{ flex: 1 }}>
            {confirming ? `Tap again to remove round ${last.round_no}` : 'Made a mistake? Undo the last round.'}
          </Text>
          <Button kind={confirming ? 'primary' : 'danger'} size="sm" icon="undo" label={confirming ? 'Undo' : `Undo round ${last.round_no}`} loading={busy} onPress={undo} />
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.md, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  headRow: { paddingVertical: space.md },
  totalRow: { borderBottomWidth: 0, paddingVertical: space.md },
  roundCol: { width: 28 },
  cell: { flex: 1, alignItems: 'center', gap: 2 },
  teamLine: { width: 18, height: 3, borderRadius: radius.pill },
  runningTotal: { fontSize: 11, lineHeight: 13 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderTopWidth: StyleSheet.hairlineWidth },
});
