import * as Clipboard from 'expo-clipboard';
import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';

import { Button, IconButton } from '@/components/button';
import { Icon } from '@/components/icon';
import { Screen } from '@/components/screen';
import { Card, Chip, EmptyState, ErrorBanner, Felt, Loading, SectionTitle } from '@/components/surfaces';
import { Text } from '@/components/text';
import { useLiveGame } from '@/hooks/use-live-game';
import { claimSeat, createGame, deleteGame, isWatching, setLiked, setWatching, updateGame } from '@/lib/api';
import { registerForPush } from '@/lib/push';
import { gameUrl, shareGame, teamLabel } from '@/lib/share';
import { errorMessage } from '@/lib/supabase';
import type { GameSummary } from '@/lib/types';
import { useAuth } from '@/providers/auth';
import { useToast } from '@/providers/toast';
import { radius, space, useColors } from '@/theme';

import { Comments } from './comments';
import { History } from './history';
import { RoundEntry } from './round-entry';
import { Scoreboard } from './scoreboard';

export function GameScreen({ code }: { code: string }) {
  const c = useColors();
  const toast = useToast();
  const { userId } = useAuth();
  const { game, rounds, error, loading, notFound, reload, setGame } = useLiveGame(code);
  const [showShare, setShowShare] = useState(false);

  const header = <Stack.Screen options={{ title: game?.title || `Game ${code}` }} />;

  if (loading && !game) return <>{header}<Screen safeTop={false}><Loading /></Screen></>;
  if (notFound) {
    return (
      <>
        {header}
        <Screen safeTop={false}>
          <EmptyState icon="cards" title="Game not found" body={`There is no game with the code ${code}. Check the code and try again.`}
            action={{ label: 'Go home', onPress: () => router.replace('/') }} />
        </Screen>
      </>
    );
  }
  if (!game) return <>{header}<Screen safeTop={false}>{error && <ErrorBanner message={error} onRetry={reload} />}</Screen></>;

  const isHost = game.created_by === userId;
  const seated = game.players.some((p) => p.user_id && p.user_id === userId);
  const canScore = isHost || seated;

  return (
    <>
      <Stack.Screen
        options={{
          title: game.title || `Game ${game.code}`,
          // Opened straight from a shared link there is nothing to go back to, so offer home
          ...(!router.canGoBack() && {
            headerLeft: () => <IconButton icon="home" label="Home" onPress={() => router.replace('/')} />,
          }),
          headerRight: () => (
            <View style={{ flexDirection: 'row' }}>
              <IconButton icon="qr" label="Show QR code" onPress={() => setShowShare(true)} />
              <IconButton icon="share" label="Share game" onPress={() => shareGame(game).then((r) => r === 'copied' && toast('Link copied'))} />
            </View>
          ),
        }}
      />
      <Screen safeTop={false} refreshing={false} onRefresh={reload}>
        <View style={{ gap: space.lg }}>
          {error && <ErrorBanner message={error} onRetry={reload} />}
          <Scoreboard game={game} />

          {game.status === 'finished' && game.winning_team && (
            <WinnerBanner game={game} canRematch={canScore} onShare={() => shareGame(game).then((r) => r === 'copied' && toast('Result copied'))} />
          )}

          {game.status === 'active' && canScore && <RoundEntry game={game} onSaved={reload} />}

          {game.status === 'active' && !canScore && (
            <Card style={styles.watchingNote}>
              <Icon name="eye" color={c.textMuted} />
              <Text variant="small" color="textMuted" style={{ flex: 1 }}>
                You are watching. Scores update by themselves as the table saves each round.
              </Text>
            </Card>
          )}

          <SocialBar game={game} canScore={canScore} onLikeChange={(liked) => setGame({ ...game, liked_by_me: liked, like_count: game.like_count + (liked ? 1 : -1) })} />

          <ClaimSeat game={game} onClaimed={reload} />

          <View>
            <SectionTitle>Rounds</SectionTitle>
            <History game={game} rounds={rounds} canEdit={canScore} onChanged={reload} />
          </View>

          <View>
            <SectionTitle>{`Comments${game.comment_count ? ` · ${game.comment_count}` : ''}`}</SectionTitle>
            <Comments gameId={game.id} />
          </View>

          {isHost && <HostSettings game={game} onChanged={reload} />}
        </View>
      </Screen>
      <ShareModal game={game} visible={showShare} onClose={() => setShowShare(false)} />
    </>
  );
}

function WinnerBanner({ game, canRematch, onShare }: { game: GameSummary; canRematch: boolean; onShare: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const team = game.winning_team!;

  const rematch = async () => {
    setBusy(true);
    try {
      const next = await createGame({
        seats: game.players.map((p) => ({ userId: p.user_id, name: p.guest_name ?? p.name })),
        targetScore: game.target_score,
        title: game.title ?? '',
        visibility: game.visibility,
      });
      router.replace(`/game/${next.code}`);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Animated.View entering={FadeInDown.springify()}>
      <Card style={[styles.winner, { borderColor: c.gold }]}>
        <Animated.View entering={ZoomIn.delay(150).springify()} style={[styles.trophy, { backgroundColor: c.gold + '26' }]}>
          <Text style={{ fontSize: 44, lineHeight: 52 }}>🏆</Text>
        </Animated.View>
        <Text variant="caption" color="textMuted">{team === 1 ? 'Team blue' : 'Team red'} wins</Text>
        <Text variant="title" align="center">{teamLabel(game, team)}</Text>
        <Text variant="small" color="textMuted" align="center">
          After {game.round_count} rounds · {game.players.filter((p) => p.team === team).map((p) => game.scores[p.seat - 1]).join(' & ')} points
        </Text>
        <View style={styles.winnerActions}>
          <Button label="Share" icon="share" kind="secondary" onPress={onShare} style={{ flex: 1 }} />
          {canRematch && <Button label="Rematch" icon="bolt" loading={busy} onPress={rematch} style={{ flex: 1 }} />}
        </View>
      </Card>
    </Animated.View>
  );
}

function SocialBar({ game, canScore, onLikeChange }: { game: GameSummary; canScore: boolean; onLikeChange: (liked: boolean) => void }) {
  const c = useColors();
  const toast = useToast();
  const { userId, requireIdentity } = useAuth();
  const [watching, setWatchingState] = useState(false);

  useEffect(() => {
    if (userId && !canScore) isWatching(game.id, userId).then(setWatchingState).catch(() => {});
  }, [game.id, userId, canScore]);

  const like = async () => {
    if (!requireIdentity() || !userId) return;
    const next = !game.liked_by_me;
    onLikeChange(next);
    try {
      await setLiked(game.id, next, userId);
    } catch (e) {
      onLikeChange(!next);
      toast(errorMessage(e), 'error');
    }
  };

  const watch = async () => {
    if (!requireIdentity() || !userId) return;
    const next = !watching;
    setWatchingState(next);
    try {
      await setWatching(game.id, next, userId);
      if (next) {
        const push = await registerForPush(userId, { ask: true });
        toast(push === 'enabled' ? 'We’ll notify you after every round' : 'Following this game');
      }
    } catch (e) {
      setWatchingState(!next);
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <View style={styles.social}>
      <Pressable accessibilityRole="button" accessibilityLabel={game.liked_by_me ? 'Unlike' : 'Like'} onPress={like}
        style={[styles.socialItem, { backgroundColor: c.card, borderColor: c.border }]}>
        <Icon name={game.liked_by_me ? 'heartFill' : 'heart'} size={20} color={game.liked_by_me ? c.negative : c.text} />
        <Text variant="small" weight="700">{game.like_count || 'Like'}</Text>
      </Pressable>
      {!canScore && game.status === 'active' && (
        <Pressable accessibilityRole="button" accessibilityLabel={watching ? 'Stop following game' : 'Follow game'} onPress={watch}
          style={[styles.socialItem, { backgroundColor: watching ? c.accent : c.card, borderColor: watching ? c.accent : c.border }]}>
          <Icon name={watching ? 'bellActive' : 'bell'} size={20} color={watching ? c.accentText : c.text} />
          <Text variant="small" weight="700" style={{ color: watching ? c.accentText : c.text }}>{watching ? 'Following' : 'Follow game'}</Text>
        </Pressable>
      )}
      <View style={[styles.socialItem, styles.code, { backgroundColor: c.cardAlt }]}>
        <Text variant="caption" color="textMuted">Code</Text>
        <Text variant="number" size={16} selectable>{game.code}</Text>
      </View>
    </View>
  );
}

function ClaimSeat({ game, onClaimed }: { game: GameSummary; onClaimed: () => void }) {
  const toast = useToast();
  const { userId, requireIdentity } = useAuth();
  const guestSeats = game.players.filter((p) => !p.user_id);
  const alreadySeated = game.players.some((p) => p.user_id === userId);
  if (alreadySeated || !guestSeats.length || game.status === 'abandoned') return null;

  const claim = async (seat: number) => {
    if (!requireIdentity()) return;
    try {
      await claimSeat(game.id, seat);
      toast('Seat claimed. This game now counts in your stats.');
      onClaimed();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <Card style={{ gap: space.md }}>
      <View>
        <Text variant="heading">Playing in this game?</Text>
        <Text variant="small" color="textMuted">Tap your name to add the game to your profile and stats.</Text>
      </View>
      <View style={styles.chips}>
        {guestSeats.map((p) => <Chip key={p.seat} icon="personCheck" label={`I’m ${p.name}`} onPress={() => claim(p.seat)} />)}
      </View>
    </Card>
  );
}

function HostSettings({ game, onChanged }: { game: GameSummary; onChanged: () => void }) {
  const toast = useToast();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const run = async (action: () => Promise<void>, done: string) => {
    try {
      await action();
      toast(done);
      onChanged();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <View>
      <SectionTitle>Game settings</SectionTitle>
      <Card style={{ gap: space.md }}>
        <View style={styles.chips}>
          <Chip icon="globe" label="Public" selected={game.visibility === 'public'}
            onPress={() => run(() => updateGame(game.id, { visibility: 'public' }), 'Shown in feeds')} />
          <Chip icon="link" label="Link only" selected={game.visibility === 'unlisted'}
            onPress={() => run(() => updateGame(game.id, { visibility: 'unlisted' }), 'Only people with the link can see it')} />
        </View>
        <Text variant="small" color="textMuted">
          {game.visibility === 'public'
            ? 'Followers of the players see this game in their feed.'
            : 'Hidden from feeds. Anyone with the link or code can still watch.'}
        </Text>
        <View style={styles.chips}>
          {game.status === 'active' && (
            <Button kind="secondary" size="sm" label="Stop game" onPress={() => run(() => updateGame(game.id, { status: 'abandoned' }), 'Game stopped')} />
          )}
          <Button
            kind="danger"
            size="sm"
            icon="trash"
            label={confirmDelete ? 'Tap again to delete' : 'Delete game'}
            onPress={() => {
              if (!confirmDelete) {
                setConfirmDelete(true);
                setTimeout(() => setConfirmDelete(false), 4000);
                return;
              }
              deleteGame(game.id).then(() => {
                toast('Game deleted');
                router.replace('/');
              }).catch((e) => toast(errorMessage(e), 'error'));
            }}
          />
        </View>
      </Card>
    </View>
  );
}

function ShareModal({ game, visible, onClose }: { game: GameSummary; visible: boolean; onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const url = gameUrl(game.code);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, { backgroundColor: c.overlay }]} onPress={onClose} accessibilityLabel="Close">
        <Pressable onPress={() => {}} style={{ width: '100%', maxWidth: 380 }}>
          <Felt style={{ alignItems: 'center', gap: space.lg }}>
            <Text variant="title" style={{ color: '#FBF8EF' }}>Scan to follow</Text>
            <View style={styles.qr}>
              <QRCode value={url} size={210} color="#0B3A29" backgroundColor="#FBF8EF" />
            </View>
            <View style={{ alignItems: 'center' }}>
              <Text variant="caption" style={{ color: 'rgba(251,248,239,0.7)' }}>Or enter code</Text>
              <Text variant="number" size={36} style={{ color: '#FBF8EF', letterSpacing: 4 }} selectable>{game.code}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: space.sm, alignSelf: 'stretch' }}>
              <Button kind="ivory" label="Copy link" icon="copy" style={{ flex: 1 }}
                onPress={() => Clipboard.setStringAsync(url).then(() => toast('Link copied'))} />
              {Platform.OS !== 'web' && (
                <Button kind="ivory" label="Share" icon="share" style={{ flex: 1 }} onPress={() => shareGame(game)} />
              )}
            </View>
            <Button kind="ghost" label="Done" onPress={onClose} style={{ alignSelf: 'center' }} />
          </Felt>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  watchingNote: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  winner: { alignItems: 'center', gap: space.sm, borderWidth: 2, paddingVertical: space.xl },
  trophy: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  winnerActions: { flexDirection: 'row', gap: space.sm, alignSelf: 'stretch', marginTop: space.md },
  social: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  socialItem: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 44, paddingHorizontal: space.lg,
    borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth,
  },
  code: { marginLeft: 'auto', borderWidth: 0 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl },
  qr: { padding: space.md, backgroundColor: '#FBF8EF', borderRadius: radius.lg },
});
