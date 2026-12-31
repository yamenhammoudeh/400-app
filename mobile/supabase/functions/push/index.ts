// Sends a push notification for one row of public.notifications.
// Called by the deliver_push trigger; see supabase/README.md for setup.
import { createClient } from 'npm:@supabase/supabase-js@2';

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const PUSH_SECRET = Deno.env.get('PUSH_SECRET') ?? '';

type Notification = {
  id: number;
  user_id: string;
  type: string;
  actor_id: string | null;
  game_id: string | null;
  data: Record<string, unknown>;
};

async function compose(n: Notification): Promise<{ title: string; body: string; url: string } | null> {
  const [{ data: actor }, { data: game }] = await Promise.all([
    n.actor_id
      ? supabase.from('profiles').select('display_name, username').eq('id', n.actor_id).single()
      : Promise.resolve({ data: null }),
    n.game_id
      ? supabase.from('game_summaries').select('code, title, scores, players, winning_team, round_count').eq('id', n.game_id).single()
      : Promise.resolve({ data: null }),
  ]);
  const who = actor?.display_name ?? 'Someone';
  const gameUrl = game ? `/game/${game.code}` : '/';
  const teamNames = (team: number) =>
    (game?.players as { team: number; name: string }[] | undefined)?.filter((p) => p.team === team).map((p) => p.name).join(' & ') ?? `Team ${team}`;
  const teamTotal = (team: number) => {
    const s = (game?.scores as number[] | undefined) ?? [0, 0, 0, 0];
    return team === 1 ? `${s[0]} / ${s[2]}` : `${s[1]} / ${s[3]}`;
  };

  switch (n.type) {
    case 'added_to_game':
      return { title: 'You are in a game', body: `${who} added you to ${game?.title || 'a game of 400'}`, url: gameUrl };
    case 'round':
      return {
        title: `Round ${n.data.round_no} saved`,
        body: `${teamNames(1)} ${teamTotal(1)} · ${teamNames(2)} ${teamTotal(2)}`,
        url: gameUrl,
      };
    case 'game_finished':
      return { title: '🏆 Game over', body: `${teamNames(game?.winning_team ?? 1)} won after ${game?.round_count} rounds`, url: gameUrl };
    case 'friend_won':
      return { title: `${who} won a game`, body: `With ${teamNames(game?.winning_team ?? 1)}. Tap to see the scoreboard.`, url: gameUrl };
    case 'new_follower':
      return { title: 'New follower', body: `${who} now follows you`, url: actor?.username ? `/u/${actor.username}` : '/' };
    case 'comment':
      return { title: `${who} commented`, body: String(n.data.body ?? ''), url: gameUrl };
    case 'like':
      return { title: `${who} liked your game`, body: game?.title || 'Tap to see the scoreboard', url: gameUrl };
    case 'seat_claimed':
      return { title: `${who} joined your game`, body: `They took seat ${n.data.seat}`, url: gameUrl };
    default:
      return null;
  }
}

Deno.serve(async (req) => {
  if (!PUSH_SECRET || req.headers.get('x-push-secret') !== PUSH_SECRET) {
    return new Response('Forbidden', { status: 403 });
  }
  const { notification_id } = await req.json();
  const { data: n } = await supabase.from('notifications').select('*').eq('id', notification_id).single();
  if (!n) return new Response('Not found', { status: 404 });

  const message = await compose(n as Notification);
  const { data: tokens } = await supabase.from('push_tokens').select('token').eq('user_id', n.user_id);
  if (!message || !tokens?.length) return Response.json({ sent: 0 });

  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(
      tokens.map(({ token }) => ({
        to: token,
        title: message.title,
        body: message.body,
        sound: 'default',
        data: { url: message.url, notification_id: n.id },
      })),
    ),
  });
  const result = await res.json();

  // Forget tokens of uninstalled apps
  const stale = (result.data ?? [])
    .map((ticket: { status: string; details?: { error?: string } }, i: number) =>
      ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered' ? tokens[i].token : null)
    .filter(Boolean);
  if (stale.length) await supabase.from('push_tokens').delete().in('token', stale);

  return Response.json({ sent: tokens.length - stale.length, message });
});
