import { supabase } from '@/lib/supabase';
import type {
  AppNotification, Comment, GameSummary, LeaderboardRow, PlayerStats, Profile, RoundRow, SeatDraft,
} from '@/lib/types';

function unwrap<T>({ data, error }: { data: T | null; error: unknown }): T {
  if (error) throw error;
  return data as T;
}

const AUTHOR = 'display_name, username, avatar_url, avatar_color';

// Games -----------------------------------------------------------------------

export async function getGameByCode(code: string): Promise<GameSummary | null> {
  return unwrap(await supabase.from('game_summaries').select('*').eq('code', code).maybeSingle());
}

export async function getRounds(gameId: string): Promise<RoundRow[]> {
  return unwrap(await supabase.from('rounds').select('*').eq('game_id', gameId).order('round_no'));
}

export async function myGames(): Promise<GameSummary[]> {
  return unwrap(await supabase.rpc('my_games', { p_limit: 40 }));
}

export async function feed(scope: 'following' | 'everyone'): Promise<GameSummary[]> {
  return unwrap(scope === 'following'
    ? await supabase.rpc('feed', { p_limit: 40 })
    : await supabase.rpc('discover', { p_limit: 40 }));
}

export async function gamesOfUser(userId: string): Promise<GameSummary[]> {
  const { data: seats } = await supabase.from('game_players').select('game_id').eq('user_id', userId).limit(60);
  const ids = (seats ?? []).map((s) => s.game_id);
  if (!ids.length) return [];
  return unwrap(await supabase.from('game_summaries').select('*').in('id', ids).eq('visibility', 'public')
    .order('updated_at', { ascending: false }).limit(30));
}

export async function createGame(input: {
  seats: SeatDraft[]; targetScore: number; title: string; visibility: 'public' | 'unlisted';
}): Promise<GameSummary> {
  const game = unwrap(await supabase.from('games').insert({
    target_score: input.targetScore,
    title: input.title.trim() || null,
    visibility: input.visibility,
  }).select('id, code').single()) as { id: string; code: string };

  const { error } = await supabase.from('game_players').insert(input.seats.map((s, i) => ({
    game_id: game.id,
    seat: i + 1,
    user_id: s.userId,
    guest_name: s.userId ? null : s.name.trim(),
  })));
  if (error) {
    await supabase.from('games').delete().eq('id', game.id);
    throw error;
  }
  return (await getGameByCode(game.code))!;
}

export async function saveRound(gameId: string, bids: number[], made: boolean[]) {
  unwrap(await supabase.from('rounds').insert({ game_id: gameId, bids, made }).select('id').single());
}

export async function undoRound(roundId: number) {
  const { error } = await supabase.from('rounds').delete().eq('id', roundId);
  if (error) throw error;
}

export async function setPendingBids(gameId: string, bids: (number | null)[] | null) {
  // Live bids are a nicety for people watching; never block scoring on them
  const filled = bids && bids.every((b) => b !== null) ? bids : null;
  await supabase.from('games').update({ pending_bids: filled }).eq('id', gameId);
}

export async function updateGame(gameId: string, patch: Partial<Pick<GameSummary, 'title' | 'visibility' | 'status'>>) {
  const { error } = await supabase.from('games').update(patch).eq('id', gameId);
  if (error) throw error;
}

export async function deleteGame(gameId: string) {
  const { error } = await supabase.from('games').delete().eq('id', gameId);
  if (error) throw error;
}

export async function claimSeat(gameId: string, seat: number) {
  const { error } = await supabase.rpc('claim_seat', { p_game_id: gameId, p_seat: seat });
  if (error) throw error;
}

export async function setLiked(gameId: string, liked: boolean, userId: string) {
  const { error } = liked
    ? await supabase.from('game_likes').insert({ game_id: gameId })
    : await supabase.from('game_likes').delete().eq('game_id', gameId).eq('user_id', userId);
  if (error) throw error;
}

export async function isWatching(gameId: string, userId: string): Promise<boolean> {
  const { data } = await supabase.from('game_watchers').select('game_id').eq('game_id', gameId).eq('user_id', userId).maybeSingle();
  return !!data;
}

export async function setWatching(gameId: string, watching: boolean, userId: string) {
  const { error } = watching
    ? await supabase.from('game_watchers').insert({ game_id: gameId })
    : await supabase.from('game_watchers').delete().eq('game_id', gameId).eq('user_id', userId);
  if (error) throw error;
}

export async function getComments(gameId: string): Promise<Comment[]> {
  return unwrap(await supabase.from('game_comments').select(`*, author:profiles(${AUTHOR})`)
    .eq('game_id', gameId).order('created_at'));
}

export async function addComment(gameId: string, body: string) {
  const { error } = await supabase.from('game_comments').insert({ game_id: gameId, body: body.trim() });
  if (error) throw error;
}

export async function deleteComment(id: number) {
  const { error } = await supabase.from('game_comments').delete().eq('id', id);
  if (error) throw error;
}

// People ----------------------------------------------------------------------

export async function getProfile(id: string): Promise<Profile | null> {
  return unwrap(await supabase.from('profiles').select('*').eq('id', id).maybeSingle());
}

export async function getProfileByUsername(username: string): Promise<Profile | null> {
  return unwrap(await supabase.from('profiles').select('*').eq('username', username).maybeSingle());
}

export async function updateProfile(id: string, patch: Partial<Pick<Profile, 'username' | 'display_name' | 'bio' | 'city' | 'avatar_url' | 'avatar_color'>>) {
  const { error } = await supabase.from('profiles').update(patch).eq('id', id);
  if (error) throw error;
}

export async function uploadAvatar(userId: string, uri: string, mimeType = 'image/jpeg'): Promise<string> {
  const body = await (await fetch(uri)).arrayBuffer();
  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const path = `${userId}/avatar-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from('avatars').upload(path, body, { contentType: mimeType, upsert: true });
  if (error) throw error;
  return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
}

export async function getStats(userId: string): Promise<PlayerStats> {
  const data = unwrap(await supabase.from('player_stats').select('*').eq('user_id', userId).maybeSingle()) as PlayerStats | null;
  return data ?? { user_id: userId, games_played: 0, wins: 0, rounds_played: 0, rounds_made: 0, best_bid: 0 };
}

export async function followCounts(userId: string) {
  const [followers, following] = await Promise.all([
    supabase.from('follows').select('*', { count: 'exact', head: true }).eq('followee_id', userId),
    supabase.from('follows').select('*', { count: 'exact', head: true }).eq('follower_id', userId),
  ]);
  return { followers: followers.count ?? 0, following: following.count ?? 0 };
}

export async function followingIds(userId: string): Promise<string[]> {
  const rows = unwrap(await supabase.from('follows').select('followee_id').eq('follower_id', userId)) as { followee_id: string }[];
  return rows.map((r) => r.followee_id);
}

export async function setFollowing(me: string, other: string, follow: boolean) {
  const { error } = follow
    ? await supabase.from('follows').insert({ follower_id: me, followee_id: other })
    : await supabase.from('follows').delete().eq('follower_id', me).eq('followee_id', other);
  if (error) throw error;
}

export async function following(userId: string): Promise<Profile[]> {
  const rows = unwrap(await supabase.from('follows').select('profile:profiles!follows_followee_id_fkey(*)')
    .eq('follower_id', userId)) as unknown as { profile: Profile }[];
  return rows.map((r) => r.profile);
}

export async function searchPeople(query: string): Promise<Profile[]> {
  const q = query.trim().replace(/^@/, '').replace(/[%,()]/g, '');
  if (q.length < 2) return [];
  return unwrap(await supabase.from('profiles').select('*').eq('is_guest', false)
    .or(`username.ilike.${q}%,display_name.ilike.%${q}%`).limit(20));
}

export async function leaderboard(): Promise<LeaderboardRow[]> {
  return unwrap(await supabase.rpc('leaderboard', { p_limit: 50 }));
}

// Notifications ---------------------------------------------------------------

export async function getNotifications(): Promise<AppNotification[]> {
  return unwrap(await supabase.from('notifications')
    .select(`*, actor:profiles!notifications_actor_id_fkey(${AUTHOR}), game:games(code, title)`)
    .order('created_at', { ascending: false }).limit(60));
}

export async function unreadCount(): Promise<number> {
  const { count } = await supabase.from('notifications').select('*', { count: 'exact', head: true }).is('read_at', null);
  return count ?? 0;
}

export async function markAllRead() {
  await supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
}

export async function savePushToken(userId: string, token: string, platform: 'ios' | 'android' | 'web') {
  await supabase.from('push_tokens').upsert({ token, user_id: userId, platform, updated_at: new Date().toISOString() });
}

export async function removePushToken(token: string) {
  await supabase.from('push_tokens').delete().eq('token', token);
}
