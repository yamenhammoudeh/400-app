import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Icon, type IconName } from '@/components/icon';
import { Screen } from '@/components/screen';
import { Card, EmptyState, ErrorBanner, Loading } from '@/components/surfaces';
import { Text } from '@/components/text';
import { useAsync } from '@/hooks/use-async';
import { getNotifications, markAllRead } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import type { AppNotification } from '@/lib/types';
import { space, useColors } from '@/theme';

function describe(n: AppNotification): { icon: IconName; text: string; href: string | null } {
  const who = n.actor?.display_name ?? 'Someone';
  const game = n.game ? (n.game.title || `game ${n.game.code}`) : 'a game';
  const href = n.game ? `/game/${n.game.code}` : null;
  switch (n.type) {
    case 'added_to_game': return { icon: 'cards', text: `${who} added you to ${game}`, href };
    case 'round': return { icon: 'bolt', text: `Round ${n.data.round_no} was saved in ${game}`, href };
    case 'game_finished': return { icon: 'trophy', text: `${game} is over. See who won`, href };
    case 'friend_won': return { icon: 'medal', text: `${who} won ${game}`, href };
    case 'new_follower': return { icon: 'personAdd', text: `${who} started following you`, href: n.actor?.username ? `/u/${n.actor.username}` : null };
    case 'comment': return { icon: 'comment', text: `${who} commented: “${String(n.data.body ?? '')}”`, href };
    case 'like': return { icon: 'heartFill', text: `${who} liked ${game}`, href };
    case 'seat_claimed': return { icon: 'personCheck', text: `${who} took seat ${n.data.seat} in ${game}`, href };
  }
}

export function NotificationsScreen() {
  const c = useColors();
  const list = useAsync(getNotifications, []);

  // Opening the inbox counts as reading it; keep the highlights for this visit
  useEffect(() => {
    if (list.data?.some((n) => !n.read_at)) markAllRead().catch(() => {});
  }, [list.data]);

  return (
    <Screen safeTop={false} refreshing={list.refreshing} onRefresh={list.refresh}>
      {list.error && <ErrorBanner message={list.error} onRetry={list.refresh} />}
      {list.loading ? <Loading /> : !list.data?.length ? (
        <EmptyState icon="bell" title="All quiet" body="You’ll hear about new followers, comments, games you’re added to and results here." />
      ) : (
        <Card style={{ padding: 0 }}>
          {list.data.map((n, i) => {
            const { icon, text, href } = describe(n);
            return (
              <Pressable
                key={n.id}
                disabled={!href}
                onPress={() => href && router.push(href as never)}
                style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border }, !n.read_at && { backgroundColor: c.accent + '12' }]}>
                <View>
                  {n.actor ? (
                    <Avatar name={n.actor.display_name} url={n.actor.avatar_url} color={n.actor.avatar_color} size={42} />
                  ) : (
                    <View style={[styles.iconOnly, { backgroundColor: c.cardAlt }]}><Icon name={icon} color={c.accent} /></View>
                  )}
                  {n.actor && (
                    <View style={[styles.mini, { backgroundColor: c.card, borderColor: c.card }]}>
                      <Icon name={icon} size={13} color={icon === 'heartFill' ? c.negative : icon === 'trophy' || icon === 'medal' ? c.gold : c.accent} />
                    </View>
                  )}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text variant="body" weight={n.read_at ? '500' : '700'}>{text}</Text>
                  <Text variant="small" color="textMuted">{timeAgo(n.created_at)}</Text>
                </View>
              </Pressable>
            );
          })}
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  iconOnly: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  mini: { position: 'absolute', right: -4, bottom: -4, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
});
