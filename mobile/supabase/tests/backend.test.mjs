// Integration tests against a running Supabase stack (`npx supabase start`).
// Run with: npm run test:backend
import { execSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import { createClient } from '@supabase/supabase-js';

// Point SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY at any stack, or use `supabase start`
const status = process.env.SUPABASE_URL ? {} : JSON.parse(execSync('npx supabase status -o json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
const URL = process.env.SUPABASE_URL ?? status.API_URL;
const ANON = process.env.SUPABASE_ANON_KEY ?? status.ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? status.SERVICE_ROLE_KEY;

const admin = createClient(URL, SERVICE, { auth: { persistSession: false } });
const anonClient = () => createClient(URL, ANON, { auth: { persistSession: false } });

async function makeUser(name, { guest = false } = {}) {
  const client = anonClient();
  if (guest) {
    const { error } = await client.auth.signInAnonymously({ options: { data: { display_name: name } } });
    assert.ifError(error);
  } else {
    const email = `${name.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@test.local`;
    const { error: createError } = await admin.auth.admin.createUser({
      email, password: 'password123', email_confirm: true, user_metadata: { display_name: name },
    });
    assert.ifError(createError);
    const { error } = await client.auth.signInWithPassword({ email, password: 'password123' });
    assert.ifError(error);
  }
  const { data: { user } } = await client.auth.getUser();
  return { client, id: user.id, name };
}

async function createGame(owner, seats, extra = {}) {
  const { data: game, error } = await owner.client.from('games').insert(extra).select().single();
  assert.ifError(error);
  const { error: seatError } = await owner.client.from('game_players').insert(
    seats.map((s, i) => ({ game_id: game.id, seat: i + 1, ...(typeof s === 'string' ? { guest_name: s } : { user_id: s.id }) })),
  );
  assert.ifError(seatError);
  return game;
}

const addRound = (who, gameId, bids, made) => who.client.from('rounds').insert({ game_id: gameId, bids, made }).select().single();
const summary = async (client, gameId) => {
  const { data, error } = await client.from('game_summaries').select('*').eq('id', gameId).single();
  assert.ifError(error);
  return data;
};
const notificationsOf = async (who, type) => {
  const { data, error } = await who.client.from('notifications').select('*').eq('type', type);
  assert.ifError(error);
  return data;
};

let ali, omar, sara, fan;

before(async () => {
  [ali, omar, sara, fan] = await Promise.all([makeUser('Ali'), makeUser('Omar'), makeUser('Sara'), makeUser('Fan')]);
});

describe('profiles', () => {
  test('signing up creates a profile; guests are marked as guests', async () => {
    const guest = await makeUser('Quick', { guest: true });
    const { data } = await guest.client.from('profiles').select('*').eq('id', guest.id).single();
    assert.equal(data.display_name, 'Quick');
    assert.equal(data.is_guest, true);
    const { data: reg } = await ali.client.from('profiles').select('is_guest').eq('id', ali.id).single();
    assert.equal(reg.is_guest, false);
  });

  test('users cannot mark themselves as non-guests or edit other profiles', async () => {
    const guest = await makeUser('Sneaky', { guest: true });
    const { error } = await guest.client.from('profiles').update({ is_guest: false }).eq('id', guest.id);
    assert.ok(error, 'is_guest must not be writable');
    const { data } = await guest.client.from('profiles').update({ display_name: 'Hacked' }).eq('id', ali.id).select();
    assert.equal(data.length, 0);
  });

  test('usernames are unique and validated', async () => {
    const handle = `ali_${Date.now() % 100000}`;
    assert.ifError((await ali.client.from('profiles').update({ username: handle }).eq('id', ali.id)).error);
    const dup = await omar.client.from('profiles').update({ username: handle.toUpperCase() }).eq('id', omar.id);
    assert.ok(dup.error, 'usernames are case-insensitive unique');
    const bad = await omar.client.from('profiles').update({ username: 'no spaces!' }).eq('id', omar.id);
    assert.ok(bad.error);
  });
});

describe('scoring', () => {
  test('rounds number themselves, scores add up, and a team wins only when the partner is not negative', async () => {
    const game = await createGame(ali, [ali, omar, sara, 'Lina']);
    assert.match(game.code, /^[A-HJ-NP-Z2-9]{6}$/);

    const r1 = await addRound(ali, game.id, [5, 5, 5, 5], [true, true, false, false]);
    assert.ifError(r1.error);
    assert.equal(r1.data.round_no, 1);

    // Ali reaches 46 but partner Sara is at -2, so no winner yet
    assert.ifError((await addRound(ali, game.id, [41, 2, 3, 2], [true, true, true, true])).error);
    let s = await summary(ali.client, game.id);
    assert.deepEqual(s.scores, [46, 7, -2, -3]);
    assert.equal(s.status, 'active');
    assert.equal(s.round_count, 2);

    // Sara gets back above zero: team 1 wins
    assert.ifError((await addRound(sara, game.id, [2, 2, 3, 2], [true, false, true, false])).error);
    s = await summary(ali.client, game.id);
    assert.deepEqual(s.scores, [48, 5, 1, -5]);
    assert.equal(s.status, 'finished');
    assert.equal(s.winning_team, 1);
    assert.ok(s.finished_at);
    assert.equal(s.players[3].name, 'Lina');
    assert.equal(s.players[1].team, 2);

    // No more rounds after the game is won
    const late = await addRound(ali, game.id, [2, 2, 2, 2], [true, true, true, true]);
    assert.match(late.error?.message ?? '', /game is over/);

    // Undoing the winning round reopens the game
    const { data: last } = await ali.client.from('rounds').select('id').eq('game_id', game.id).eq('round_no', 3).single();
    assert.ifError((await ali.client.from('rounds').delete().eq('id', last.id)).error);
    s = await summary(ali.client, game.id);
    assert.equal(s.status, 'active');
    assert.equal(s.winning_team, null);
    assert.equal(s.finished_at, null);
  });

  test('bids outside the allowed list and missing results are rejected', async () => {
    const game = await createGame(ali, [ali, 'B', 'C', 'D']);
    assert.match((await addRound(ali, game.id, [8, 2, 2, 2], [true, true, true, true])).error?.message ?? '', /Bid 8 is not allowed/);
    assert.ok((await addRound(ali, game.id, [2, 2, 2], [true, true, true])).error);
    assert.ok((await addRound(ali, game.id, [2, 2, 2, 2], [true, null, true, true])).error);
  });

  test('only the last round can be undone', async () => {
    const game = await createGame(ali, [ali, 'B', 'C', 'D']);
    const first = await addRound(ali, game.id, [2, 2, 2, 2], [true, true, true, true]);
    await addRound(ali, game.id, [3, 3, 3, 3], [true, true, true, true]);
    const { error } = await ali.client.from('rounds').delete().eq('id', first.data.id);
    assert.match(error?.message ?? '', /Only the last round/);
  });

  test('custom target score is respected', async () => {
    const game = await createGame(ali, [ali, 'B', 'C', 'D'], { target_score: 21 });
    await addRound(ali, game.id, [14, 2, 7, 2], [true, false, true, false]);
    assert.equal((await summary(ali.client, game.id)).status, 'active');
    await addRound(ali, game.id, [7, 2, 2, 2], [true, false, true, false]);
    const s = await summary(ali.client, game.id);
    assert.equal(s.status, 'finished');
    assert.equal(s.winning_team, 1);
  });
});

describe('permissions', () => {
  test('people who are not at the table cannot score, edit or undo', async () => {
    const game = await createGame(ali, [ali, 'B', 'C', 'D']);
    assert.ok((await addRound(fan, game.id, [2, 2, 2, 2], [true, true, true, true])).error);
    const { data: updated } = await fan.client.from('games').update({ title: 'Mine now' }).eq('id', game.id).select();
    assert.equal(updated.length, 0);
    const { error: seatError } = await fan.client.from('game_players').update({ guest_name: 'X' }).eq('game_id', game.id).eq('seat', 2);
    assert.ifError(seatError);
    const { data: seats } = await fan.client.from('game_players').select('guest_name').eq('game_id', game.id).eq('seat', 2).single();
    assert.equal(seats.guest_name, 'B');
  });

  test('scorekeepers cannot declare a winner by hand', async () => {
    const game = await createGame(ali, [ali, 'B', 'C', 'D']);
    const { error } = await ali.client.from('games').update({ status: 'finished' }).eq('id', game.id);
    assert.ok(error);
    const { error: e2 } = await ali.client.from('games').update({ winning_team: 1 }).eq('id', game.id);
    assert.ok(e2);
  });

  test('anyone with the link can watch without signing in', async () => {
    const game = await createGame(ali, [ali, 'B', 'C', 'D']);
    await addRound(ali, game.id, [4, 4, 4, 4], [true, false, true, false]);
    const { data, error } = await anonClient().from('game_summaries').select('*').eq('code', game.code).single();
    assert.ifError(error);
    assert.deepEqual(data.scores, [4, -4, 4, -4]);
  });

  test('seated registered players can score too, and live bids are shared', async () => {
    const game = await createGame(ali, [ali, omar, 'C', 'D']);
    assert.ifError((await omar.client.from('games').update({ pending_bids: [5, 3, 2, 4] }).eq('id', game.id)).error);
    assert.deepEqual((await summary(fan.client, game.id)).pending_bids, [5, 3, 2, 4]);
    assert.ifError((await addRound(omar, game.id, [5, 3, 2, 4], [true, true, true, true])).error);
    assert.equal((await summary(fan.client, game.id)).pending_bids, null, 'saving a round clears live bids');
  });
});

describe('social', () => {
  test('claiming a guest seat links the game to your profile and tells the host', async () => {
    const game = await createGame(ali, [ali, 'Guest Omar', 'C', 'D']);
    assert.ifError((await fan.client.rpc('claim_seat', { p_game_id: game.id, p_seat: 2 })).error);
    const s = await summary(fan.client, game.id);
    assert.equal(s.players[1].user_id, fan.id);
    assert.ok((await fan.client.rpc('claim_seat', { p_game_id: game.id, p_seat: 3 })).error, 'one seat per person');
    assert.ok((await omar.client.rpc('claim_seat', { p_game_id: game.id, p_seat: 2 })).error, 'seat already taken');
    const notes = await notificationsOf(ali, 'seat_claimed');
    assert.ok(notes.some((n) => n.game_id === game.id && n.actor_id === fan.id));
  });

  test('followers, likes, comments and game results create notifications', async () => {
    const supporter = await makeUser('Supporter');
    assert.ifError((await supporter.client.from('follows').insert({ follower_id: supporter.id, followee_id: omar.id })).error);
    assert.ok((await notificationsOf(omar, 'new_follower')).some((n) => n.actor_id === supporter.id));

    const game = await createGame(ali, ['Guest', omar, 'C', sara]);
    assert.ok((await notificationsOf(omar, 'added_to_game')).some((n) => n.game_id === game.id));

    const watcher = await makeUser('Watcher');
    assert.ifError((await watcher.client.from('game_watchers').insert({ game_id: game.id })).error);
    await addRound(ali, game.id, [2, 2, 2, 2], [true, true, true, true]);
    assert.ok((await notificationsOf(watcher, 'round')).some((n) => n.game_id === game.id), 'watchers hear about each round');
    assert.equal((await notificationsOf(omar, 'round')).filter((n) => n.game_id === game.id).length, 0, 'players at the table are not spammed');

    // Team 2 (Omar & Sara) wins
    await addRound(ali, game.id, [2, 41, 2, 2], [true, true, true, true]);
    assert.equal((await summary(ali.client, game.id)).winning_team, 2);
    assert.ok((await notificationsOf(omar, 'game_finished')).some((n) => n.game_id === game.id));
    assert.ok((await notificationsOf(watcher, 'game_finished')).some((n) => n.game_id === game.id));
    assert.ok((await notificationsOf(supporter, 'friend_won')).some((n) => n.game_id === game.id && n.actor_id === omar.id));

    assert.ifError((await fan.client.from('game_likes').insert({ game_id: game.id })).error);
    assert.ifError((await fan.client.from('game_comments').insert({ game_id: game.id, body: 'Mabrook!' })).error);
    assert.ok((await notificationsOf(ali, 'like')).some((n) => n.game_id === game.id));
    const comments = await notificationsOf(omar, 'comment');
    assert.ok(comments.some((n) => n.game_id === game.id && n.data.body === 'Mabrook!'));
    const s = await summary(fan.client, game.id);
    assert.equal(s.like_count, 1);
    assert.equal(s.liked_by_me, true);
    assert.equal(s.comment_count, 1);

    // Notifications are private
    const { data: peek } = await fan.client.from('notifications').select('*').eq('user_id', omar.id);
    assert.equal(peek.length, 0);
  });

  test('feed shows games of people you follow; stats and leaderboard count finished games', async () => {
    const follower = await makeUser('Follower');
    await follower.client.from('follows').insert({ follower_id: follower.id, followee_id: sara.id });
    const { data: feed, error } = await follower.client.rpc('feed', { p_limit: 50 });
    assert.ifError(error);
    assert.ok(feed.length > 0 && feed.every((g) => g.players.some((p) => p.user_id === sara.id)));

    const { data: stats } = await sara.client.from('player_stats').select('*').eq('user_id', sara.id).single();
    assert.ok(stats.games_played >= 1 && stats.wins >= 1, JSON.stringify(stats));
    assert.ok(stats.rounds_made <= stats.rounds_played);

    const { data: board, error: boardError } = await anonClient().rpc('leaderboard', { p_limit: 100 });
    assert.ifError(boardError);
    assert.ok(board.some((r) => r.user_id === sara.id));
    for (let i = 1; i < board.length; i++) assert.ok(board[i - 1].wins >= board[i].wins);

    const { data: mine } = await ali.client.rpc('my_games', { p_limit: 100 });
    assert.ok(mine.length >= 5);
    assert.ok(mine.every((g) => g.created_by === ali.id || g.players.some((p) => p.user_id === ali.id)));
  });
});
