import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/avatar';
import { Button, IconButton, tap } from '@/components/button';
import { Icon } from '@/components/icon';
import { Screen } from '@/components/screen';
import { Card, Chip, SectionTitle } from '@/components/surfaces';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { createGame, following, searchPeople } from '@/lib/api';
import { suggestNames } from '@/lib/names';
import { registerForPush } from '@/lib/push';
import { DEFAULT_TARGET, TARGET_OPTIONS, teamOfSeat } from '@/lib/rules';
import { errorMessage } from '@/lib/supabase';
import type { Profile, SeatDraft } from '@/lib/types';
import { useAuth } from '@/providers/auth';
import { useToast } from '@/providers/toast';
import { radius, space, teamColor, teamSoft, useColors } from '@/theme';

const EMPTY: SeatDraft = { userId: null, name: '' };

export function NewGameScreen() {
  const c = useColors();
  const toast = useToast();
  const { userId, profile } = useAuth();
  const [draft, setSeats] = useState<SeatDraft[] | null>(null);
  const [friends, setFriends] = useState<Profile[]>([]);
  const [target, setTarget] = useState<number>(DEFAULT_TARGET);
  const [title, setTitle] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'unlisted'>('public');
  const [creating, setCreating] = useState(false);
  const [focused, setFocused] = useState<number | null>(null);
  const insets = useSafeAreaInsets();

  // You usually play, so you take the first seat until the form is edited
  const seats = draft ?? [
    profile ? { userId: profile.id, name: profile.display_name, username: profile.username } : EMPTY,
    EMPTY, EMPTY, EMPTY,
  ];

  useEffect(() => {
    if (userId) following(userId).then(setFriends).catch(() => {});
  }, [userId]);

  const update = (i: number, seat: SeatDraft) => setSeats(seats.map((x, j) => (j === i ? seat : x)));
  const ready = seats.every((s) => s.name.trim());
  const duplicate = seats.some((s, i) => s.userId && seats.findIndex((t) => t.userId === s.userId) !== i);

  const shuffle = () => {
    tap();
    const next = [...seats];
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    setSeats(next);
  };

  const create = async () => {
    setCreating(true);
    try {
      const game = await createGame({ seats, targetScore: target, title, visibility });
      if (userId) registerForPush(userId, { ask: true }).catch(() => {});
      router.replace(`/game/${game.code}`);
    } catch (e) {
      toast(errorMessage(e), 'error');
      setCreating(false);
    }
  };

  return (
    <Screen
      safeTop={false}
      footer={
        <View style={[styles.footer, { backgroundColor: c.background, borderColor: c.border, paddingBottom: insets.bottom + space.lg }]}>
          <Button
            label={duplicate ? 'Someone is in two seats' : ready ? 'Start game' : 'Add all four players'}
            size="lg"
            icon="cards"
            disabled={!ready || duplicate}
            loading={creating}
            onPress={create}
            style={{ width: '100%', maxWidth: 640 }}
          />
        </View>
      }>
      <View style={styles.teamsHead}>
        <Text variant="small" color="textMuted" style={{ flex: 1 }}>Partners sit across from each other. Seat order is the playing order.</Text>
        <Button kind="secondary" size="sm" icon="bolt" label="Shuffle" onPress={shuffle} />
      </View>

      <View style={{ gap: space.md }}>
        {([1, 2] as const).map((team) => (
          <Card key={team} style={[styles.team, { backgroundColor: teamSoft(c, team), borderColor: 'transparent' }]}>
            <View style={styles.teamTitle}>
              <View style={[styles.dot, { backgroundColor: teamColor(c, team) }]} />
              <Text variant="caption" style={{ color: teamColor(c, team) }}>{team === 1 ? 'Team blue' : 'Team red'}</Text>
            </View>
            {[0, 1, 2, 3].filter((i) => teamOfSeat(i + 1) === team).map((i) => (
              <SeatInput
                key={i}
                index={i}
                seat={seats[i]}
                friends={friends}
                me={profile}
                taken={seats.filter((_, j) => j !== i).map((s) => s.userId).filter(Boolean) as string[]}
                focused={focused === i}
                onFocus={() => setFocused(i)}
                onBlur={() => setFocused((f) => (f === i ? null : f))}
                onChange={(s) => update(i, s)}
              />
            ))}
          </Card>
        ))}
      </View>

      <SectionTitle>Play to</SectionTitle>
      <View style={styles.chips}>
        {TARGET_OPTIONS.map((t) => (
          <Chip key={t} label={`${t}${t === DEFAULT_TARGET ? ' (classic)' : ''}`} selected={target === t} onPress={() => setTarget(t)} />
        ))}
      </View>

      <SectionTitle>Details</SectionTitle>
      <View style={{ gap: space.md }}>
        <TextField placeholder="Name this game (optional), e.g. Friday at Sami’s" value={title} onChangeText={setTitle} maxLength={60} />
        <View style={styles.chips}>
          <Chip icon="globe" label="Public" selected={visibility === 'public'} onPress={() => setVisibility('public')} />
          <Chip icon="link" label="Link only" selected={visibility === 'unlisted'} onPress={() => setVisibility('unlisted')} />
        </View>
        <Text variant="small" color="textMuted">
          {visibility === 'public' ? 'Shows up in your followers’ feeds.' : 'Only people you send the link or code to can watch.'}
        </Text>
      </View>
    </Screen>
  );
}

function SeatInput({ index, seat, friends, me, taken, focused, onFocus, onBlur, onChange }: {
  index: number; seat: SeatDraft; friends: Profile[]; me: Profile | null; taken: string[]; focused: boolean;
  onFocus: () => void; onBlur: () => void; onChange: (seat: SeatDraft) => void;
}) {
  const c = useColors();
  const [found, setFound] = useState<{ query: string; people: Profile[] } | null>(null);
  const query = seat.userId ? '' : seat.name;
  const trimmed = query.trim();
  const results = trimmed.length >= 2 && found?.query === trimmed ? found.people : [];

  useEffect(() => {
    if (trimmed.length < 2) return;
    const t = setTimeout(() => searchPeople(trimmed).then((people) => setFound({ query: trimmed, people }), () => {}), 250);
    return () => clearTimeout(t);
  }, [trimmed]);

  const pool = [...(me && !me.is_guest ? [me] : []), ...friends, ...results]
    .filter((p, i, all) => all.findIndex((q) => q.id === p.id) === i)
    .filter((p) => !taken.includes(p.id));
  const q = query.trim().toLowerCase();
  const people = (q
    ? pool.filter((p) => p.display_name.toLowerCase().includes(q) || p.username?.toLowerCase().startsWith(q.replace(/^@/, '')))
    : pool).slice(0, 4);
  const names = suggestNames(query);
  const showSuggestions = focused && !seat.userId && (people.length > 0 || names.length > 0);

  if (seat.userId) {
    return (
      <View style={[styles.picked, { backgroundColor: c.card }]}>
        <Avatar name={seat.name} size={36} color={teamColor(c, teamOfSeat(index + 1))} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="body" weight="700" numberOfLines={1}>{seat.name}</Text>
          <Text variant="small" color="textMuted">{seat.username ? `@${seat.username}` : 'Player'} · seat {index + 1}</Text>
        </View>
        <IconButton icon="close" label={`Remove ${seat.name}`} onPress={() => onChange(EMPTY)} color={c.textMuted} />
      </View>
    );
  }

  return (
    <View style={{ gap: space.xs }}>
      <TextField
        placeholder={`Seat ${index + 1}: name or @username`}
        value={seat.name}
        onChangeText={(name) => onChange({ userId: null, name })}
        onFocus={onFocus}
        onBlur={() => setTimeout(onBlur, 150)}
        autoCapitalize="words"
        autoCorrect={false}
        maxLength={40}
        left={<Icon name="person" size={20} color={c.textMuted} />}
      />
      {showSuggestions && (
        <View style={[styles.suggestions, { backgroundColor: c.card, borderColor: c.border }]}>
          {people.map((p) => (
            <Pressable key={p.id} style={styles.suggestion} onPress={() => onChange({ userId: p.id, name: p.display_name, username: p.username })}>
              <Avatar name={p.display_name} url={p.avatar_url} color={p.avatar_color} size={28} />
              <Text variant="body" weight="600" numberOfLines={1} style={{ flex: 1 }}>{p.display_name}</Text>
              <Text variant="small" color="textMuted">{p.id === me?.id ? 'You' : p.username ? `@${p.username}` : ''}</Text>
            </Pressable>
          ))}
          {names.map((n) => (
            <Pressable key={n} style={styles.suggestion} onPress={() => onChange({ userId: null, name: n })}>
              <View style={[styles.guestIcon, { backgroundColor: c.cardAlt }]}>
                <Icon name="person" size={16} color={c.textMuted} />
              </View>
              <Text variant="body" numberOfLines={1} style={{ flex: 1 }}>{n}</Text>
              <Text variant="small" color="textMuted">Guest</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  teamsHead: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.md },
  team: { gap: space.md },
  teamTitle: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dot: { width: 10, height: 10, borderRadius: 5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  picked: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.md, padding: space.sm, paddingLeft: space.md },
  suggestions: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.md, minHeight: 48 },
  guestIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  footer: { padding: space.lg, borderTopWidth: StyleSheet.hairlineWidth, alignItems: 'center' },
});
