import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { FollowButton } from '@/components/follow-button';
import { GameCard } from '@/components/game-card';
import { Icon, type IconName } from '@/components/icon';
import { Screen } from '@/components/screen';
import { Card, EmptyState, ErrorBanner, Felt, Loading, SectionTitle } from '@/components/surfaces';
import { Text } from '@/components/text';
import { useAsync } from '@/hooks/use-async';
import { followCounts, followingIds, gamesOfUser, getProfileByUsername, getStats } from '@/lib/api';
import { percent } from '@/lib/format';
import { pushPermission, registerForPush } from '@/lib/push';
import type { Profile } from '@/lib/types';
import { useAuth } from '@/providers/auth';
import { useToast } from '@/providers/toast';
import { radius, space, useColors } from '@/theme';

export function MyProfileScreen() {
  const { session, profile, isGuest, signOut, userId } = useAuth();
  const toast = useToast();
  const c = useColors();
  const [push, setPush] = useState<string>('unavailable');

  useEffect(() => {
    pushPermission().then(setPush).catch(() => {});
  }, []);

  if (!session) {
    return (
      <Screen title="Profile">
        <Felt style={{ gap: space.md }}>
          <Text variant="title" style={{ color: '#FBF8EF' }}>Join the table</Text>
          <Text variant="small" style={{ color: 'rgba(251,248,239,0.8)' }}>
            Keep your games and stats, follow friends and get notified when they win.
          </Text>
          <Button kind="ivory" label="Get started" icon="login" onPress={() => router.push('/welcome')} />
        </Felt>
      </Screen>
    );
  }
  if (!profile) return <Screen title="Profile"><Loading /></Screen>;

  return (
    <ProfileBody profile={profile} isMe>
      {isGuest && (
        <Card style={[styles.save, { borderColor: c.gold }]}>
          <Icon name="stars" color={c.gold} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="body" weight="700">Save your profile</Text>
            <Text variant="small" color="textMuted">Add your email so you never lose your games, and sign in on any phone.</Text>
          </View>
          <Button size="sm" label="Save" onPress={() => router.push({ pathname: '/welcome', params: { mode: 'save' } })} />
        </Card>
      )}

      <SectionTitle>Settings</SectionTitle>
      <Card style={{ padding: 0 }}>
        {push !== 'unavailable' && (
          <SettingRow
            icon="bell"
            label="Notifications"
            value={push === 'granted' ? 'On' : 'Off'}
            onPress={async () => {
              if (!userId) return;
              const result = await registerForPush(userId, { ask: true });
              setPush(result === 'enabled' ? 'granted' : 'denied');
              toast(result === 'enabled' ? 'Notifications are on' : 'Turn on notifications for 400 in your phone’s Settings');
            }}
          />
        )}
        {!isGuest && session.user.email && <SettingRow icon="mail" label="Email" value={session.user.email} />}
        <SettingRow icon="logout" label={isGuest ? 'Leave guest profile' : 'Sign out'} danger onPress={signOut} />
      </Card>
      {isGuest && (
        <Text variant="small" color="textMuted" style={{ marginTop: space.sm }}>
          Guest profiles live on this phone only. Leaving one without saving it loses its games.
        </Text>
      )}
    </ProfileBody>
  );
}

export function UserProfileScreen({ username }: { username: string }) {
  const user = useAsync(() => getProfileByUsername(username), [username]);
  if (user.loading) return <Screen safeTop={false}><Loading /></Screen>;
  if (user.error) return <Screen safeTop={false}><ErrorBanner message={user.error} onRetry={user.refresh} /></Screen>;
  if (!user.data) {
    return (
      <Screen safeTop={false}>
        <EmptyState icon="person" title="Player not found" body={`Nobody is called @${username}.`} />
      </Screen>
    );
  }
  return <ProfileBody profile={user.data} isMe={false} safeTop={false} />;
}

function ProfileBody({ profile, isMe, children, safeTop = true }: { profile: Profile; isMe: boolean; children?: React.ReactNode; safeTop?: boolean }) {
  const c = useColors();
  const { userId } = useAuth();
  const [following, setFollowing] = useState(false);
  const stats = useAsync(() => getStats(profile.id), [profile.id]);
  const counts = useAsync(() => followCounts(profile.id), [profile.id]);
  const games = useAsync(() => gamesOfUser(profile.id), [profile.id]);

  useEffect(() => {
    if (userId && !isMe) followingIds(userId).then((ids) => setFollowing(ids.includes(profile.id))).catch(() => {});
  }, [userId, isMe, profile.id]);

  const s = stats.data;
  return (
    <Screen
      safeTop={safeTop}
      refreshing={stats.refreshing}
      onRefresh={() => {
        stats.refresh();
        counts.refresh();
        games.refresh();
      }}>
      <View style={styles.header}>
        <Avatar name={profile.display_name} url={profile.avatar_url} color={profile.avatar_color} size={96} />
        <View style={{ alignItems: 'center', gap: 2 }}>
          <Text variant="title" align="center">{profile.display_name}</Text>
          <Text variant="small" color="textMuted" align="center">
            {[profile.username && `@${profile.username}`, profile.city, profile.is_guest && 'Guest'].filter(Boolean).join(' · ')}
          </Text>
        </View>
        {profile.bio ? <Text variant="body" align="center" style={{ maxWidth: 420 }}>{profile.bio}</Text> : null}
        <View style={styles.counts}>
          <Count value={counts.data?.followers} label="Followers" />
          <View style={[styles.divider, { backgroundColor: c.border }]} />
          <Count value={counts.data?.following} label="Following" />
        </View>
        {isMe ? (
          <Button kind="secondary" size="sm" icon="edit" label="Edit profile" onPress={() => router.push('/edit-profile')} />
        ) : (
          <FollowButton
            userId={profile.id}
            following={following}
            size="md"
            onChange={(on) => {
              setFollowing(on);
              counts.reload();
            }}
          />
        )}
      </View>

      <View style={styles.stats}>
        <Stat icon="cards" label="Games" value={s ? String(s.games_played) : '–'} />
        <Stat icon="trophy" label="Wins" value={s ? String(s.wins) : '–'} highlight />
        <Stat icon="leaderboard" label="Win rate" value={s ? percent(s.wins, s.games_played) : '–'} />
        <Stat icon="check" label="Bids made" value={s ? percent(s.rounds_made, s.rounds_played) : '–'} />
        <Stat icon="fire" label="Best bid" value={s?.best_bid ? String(s.best_bid) : '–'} />
        <Stat icon="history" label="Rounds" value={s ? String(s.rounds_played) : '–'} />
      </View>

      {children}

      <SectionTitle>Games</SectionTitle>
      {games.loading ? <Loading /> : games.data?.length ? (
        <View style={{ gap: space.md }}>{games.data.map((g) => <GameCard key={g.id} game={g} />)}</View>
      ) : (
        <Text variant="small" color="textMuted">{isMe ? 'Your public games show up here.' : 'No public games yet.'}</Text>
      )}
    </Screen>
  );
}

function Count({ value, label }: { value?: number; label: string }) {
  return (
    <View style={{ alignItems: 'center', minWidth: 88 }}>
      <Text variant="number" size={22}>{value ?? '–'}</Text>
      <Text variant="small" color="textMuted">{label}</Text>
    </View>
  );
}

function Stat({ icon, label, value, highlight }: { icon: IconName; label: string; value: string; highlight?: boolean }) {
  const c = useColors();
  return (
    <View style={[styles.stat, { backgroundColor: highlight ? c.gold + '22' : c.card, borderColor: highlight ? c.gold : c.border }]}>
      <Icon name={icon} size={18} color={highlight ? c.gold : c.textMuted} />
      <Text variant="number" size={24}>{value}</Text>
      <Text variant="caption" color="textMuted">{label}</Text>
    </View>
  );
}

function SettingRow({ icon, label, value, onPress, danger }: { icon: IconName; label: string; value?: string; onPress?: () => void; danger?: boolean }) {
  const c = useColors();
  return (
    <Card onPress={onPress} style={styles.setting}>
      <Icon name={icon} size={20} color={danger ? c.negative : c.textMuted} />
      <Text variant="body" weight="600" style={{ flex: 1, color: danger ? c.negative : c.text }}>{label}</Text>
      {value && <Text variant="small" color="textMuted" numberOfLines={1} style={{ maxWidth: 200 }}>{value}</Text>}
      {onPress && !danger && <Icon name="chevron" size={16} color={c.textMuted} />}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: space.md, marginBottom: space.xl },
  counts: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  divider: { width: 1, height: 32 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  stat: { width: '31%', flexGrow: 1, minWidth: 96, borderRadius: radius.lg, borderWidth: 1, padding: space.md, gap: 4 },
  save: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.xl, borderWidth: 1.5 },
  setting: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: 0, borderWidth: 0, backgroundColor: 'transparent', minHeight: 56 },
});
