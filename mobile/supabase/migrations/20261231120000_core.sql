-- 400 scoreboard: profiles, games, rounds, social graph and notifications.
-- Scores are always derived from rounds; the server decides when a game is won.

create extension if not exists citext with schema extensions;
create extension if not exists pg_net with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Game rules
-- ---------------------------------------------------------------------------

create function public.allowed_bids() returns smallint[]
language sql immutable as $$ select array[2,3,4,5,6,7,10,12,14,16,27,41]::smallint[] $$;

create function private.generate_game_code() returns text
language plpgsql volatile as $$
declare
  -- No 0/O/1/I so codes can be read aloud and typed without mistakes
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  candidate text;
begin
  loop
    candidate := '';
    for i in 1..6 loop
      candidate := candidate || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.games where code = candidate);
  end loop;
  return candidate;
end $$;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username extensions.citext unique check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  display_name text not null default 'Player' check (char_length(btrim(display_name)) between 1 and 40),
  avatar_url text,
  avatar_color text not null default '#0E6B4C' check (avatar_color ~ '^#[0-9A-Fa-f]{6}$'),
  bio text check (char_length(bio) <= 160),
  city text check (char_length(city) <= 40),
  is_guest boolean not null default true,
  created_at timestamptz not null default now()
);

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, is_guest, avatar_color)
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''), 'Player'),
    coalesce(new.is_anonymous, false),
    (array['#0E6B4C','#2A5BD7','#D7263D','#E3A72F','#7B4FD6','#0F8B8D','#C2410C','#BE185D'])[1 + floor(random() * 8)::int]
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Upgrading a guest account to an email account flips is_guest
create function private.handle_user_updated() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(old.is_anonymous, false) and not coalesce(new.is_anonymous, false) then
    update public.profiles set is_guest = false where id = new.id;
  end if;
  return new;
end $$;

create trigger on_auth_user_updated after update of is_anonymous on auth.users
  for each row execute function private.handle_user_updated();

create table public.push_tokens (
  token text primary key,
  user_id uuid not null references public.profiles on delete cascade,
  platform text not null check (platform in ('ios', 'android', 'web')),
  updated_at timestamptz not null default now()
);
create index on public.push_tokens (user_id);

create table public.follows (
  follower_id uuid not null references public.profiles on delete cascade,
  followee_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index on public.follows (followee_id);

-- ---------------------------------------------------------------------------
-- Games
-- ---------------------------------------------------------------------------

create table public.games (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default private.generate_game_code(),
  created_by uuid not null default auth.uid() references public.profiles on delete cascade,
  title text check (char_length(title) <= 60),
  status text not null default 'active' check (status in ('active', 'finished', 'abandoned')),
  visibility text not null default 'public' check (visibility in ('public', 'unlisted')),
  target_score smallint not null default 41 check (target_score between 11 and 200),
  winning_team smallint check (winning_team in (1, 2)),
  -- Bids typed in for the round in progress, so people following the link see them live
  pending_bids smallint[] check (pending_bids is null or array_length(pending_bids, 1) = 4),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz
);
create index on public.games (created_by);
create index on public.games (updated_at desc);

create table public.game_players (
  game_id uuid not null references public.games on delete cascade,
  seat smallint not null check (seat between 1 and 4),
  -- Seats 1 & 3 play together against seats 2 & 4
  team smallint generated always as (case when seat % 2 = 1 then 1 else 2 end) stored,
  user_id uuid references public.profiles on delete set null,
  guest_name text check (char_length(btrim(guest_name)) between 1 and 40),
  primary key (game_id, seat),
  unique (game_id, user_id),
  check (user_id is not null or guest_name is not null)
);
create index on public.game_players (user_id);

create table public.rounds (
  id bigint generated always as identity primary key,
  game_id uuid not null references public.games on delete cascade,
  round_no int not null,
  bids smallint[] not null check (array_length(bids, 1) = 4),
  made boolean[] not null check (array_length(made, 1) = 4),
  created_by uuid default auth.uid() references public.profiles on delete set null,
  created_at timestamptz not null default now(),
  unique (game_id, round_no)
);

create table public.game_likes (
  game_id uuid not null references public.games on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (game_id, user_id)
);

create table public.game_comments (
  id bigint generated always as identity primary key,
  game_id uuid not null references public.games on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 280),
  created_at timestamptz not null default now()
);
create index on public.game_comments (game_id, created_at);

-- People who asked for live updates on a game they are not playing in
create table public.game_watchers (
  game_id uuid not null references public.games on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (game_id, user_id)
);

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  type text not null check (type in ('added_to_game', 'round', 'game_finished', 'friend_won', 'new_follower', 'comment', 'like', 'seat_claimed')),
  actor_id uuid references public.profiles on delete set null,
  game_id uuid references public.games on delete cascade,
  data jsonb not null default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Scoring
-- ---------------------------------------------------------------------------

create function public.game_seat_scores(p_game_id uuid) returns int[]
language sql stable security definer set search_path = '' as $$
  select array[
    coalesce(sum(case when r.made[1] then r.bids[1] else -r.bids[1] end), 0)::int,
    coalesce(sum(case when r.made[2] then r.bids[2] else -r.bids[2] end), 0)::int,
    coalesce(sum(case when r.made[3] then r.bids[3] else -r.bids[3] end), 0)::int,
    coalesce(sum(case when r.made[4] then r.bids[4] else -r.bids[4] end), 0)::int
  ]
  from public.rounds r where r.game_id = p_game_id
$$;

-- A team wins when one partner reaches the target while the other is not negative
create function public.winning_team(scores int[], target int) returns smallint
language sql immutable as $$
  select case
    when (scores[1] >= target and scores[3] >= 0) or (scores[3] >= target and scores[1] >= 0) then 1
    when (scores[2] >= target and scores[4] >= 0) or (scores[4] >= target and scores[2] >= 0) then 2
  end::smallint
$$;

create function public.is_scorekeeper(p_game_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.games g
    where g.id = p_game_id
      and (g.created_by = auth.uid()
           or exists (select 1 from public.game_players p where p.game_id = g.id and p.user_id = auth.uid()))
  )
$$;

create function private.before_round_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  g public.games;
  b smallint;
begin
  select * into g from public.games where id = new.game_id for update;
  if g.status <> 'active' then
    raise exception 'This game is over. Undo the last round to keep playing.' using errcode = 'P0001';
  end if;
  foreach b in array new.bids loop
    if b is null or not (b = any (public.allowed_bids())) then
      raise exception 'Bid % is not allowed', b using errcode = 'P0001';
    end if;
  end loop;
  if array_position(new.made, null) is not null then
    raise exception 'Every player needs a result' using errcode = 'P0001';
  end if;
  new.round_no := coalesce((select max(round_no) from public.rounds where game_id = new.game_id), 0) + 1;
  return new;
end $$;

create trigger before_round_insert before insert on public.rounds
  for each row execute function private.before_round_insert();

-- Recompute the game's state from its rounds after any change
create function private.refresh_game_state(p_game_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g public.games;
  winner smallint;
begin
  select * into g from public.games where id = p_game_id;
  if g.id is null or g.status = 'abandoned' then return; end if;
  winner := public.winning_team(public.game_seat_scores(p_game_id), g.target_score);
  update public.games set
    status = case when winner is null then 'active' else 'finished' end,
    winning_team = winner,
    finished_at = case when winner is null then null else coalesce(finished_at, now()) end,
    pending_bids = null,
    updated_at = now()
  where id = p_game_id;
end $$;

create function private.after_round_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.refresh_game_state(coalesce(new.game_id, old.game_id));
  return null;
end $$;

create trigger after_round_change after insert or delete on public.rounds
  for each row execute function private.after_round_change();

-- Only the latest round can be undone
create function private.before_round_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.round_no <> (select max(round_no) from public.rounds where game_id = old.game_id) then
    raise exception 'Only the last round can be undone' using errcode = 'P0001';
  end if;
  return old;
end $$;

create trigger before_round_delete before delete on public.rounds
  for each row execute function private.before_round_delete();

create function private.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger games_touch before update on public.games
  for each row execute function private.touch_updated_at();

-- Scorekeepers may change these columns only; status and winner come from rounds
create function private.guard_game_update() returns trigger
language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.created_by <> old.created_by or new.code <> old.code
       or new.winning_team is distinct from old.winning_team
       or new.finished_at is distinct from old.finished_at
       or new.target_score <> old.target_score and exists (select 1 from public.rounds where game_id = old.id)
       or (new.status <> old.status and not (new.status = 'abandoned' and old.status = 'active')) then
      raise exception 'That change is not allowed' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

create trigger games_guard before update on public.games
  for each row execute function private.guard_game_update();

-- Claim a guest seat for your own profile, so the game counts in your stats
create function public.claim_seat(p_game_id uuid, p_seat smallint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  owner uuid;
begin
  if me is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if exists (select 1 from public.game_players where game_id = p_game_id and user_id = me) then
    raise exception 'You already have a seat in this game' using errcode = 'P0001';
  end if;
  update public.game_players set user_id = me
  where game_id = p_game_id and seat = p_seat and user_id is null;
  if not found then
    raise exception 'That seat is already taken' using errcode = 'P0001';
  end if;
  select created_by into owner from public.games where id = p_game_id;
  if owner <> me then
    insert into public.notifications (user_id, type, actor_id, game_id, data)
    values (owner, 'seat_claimed', me, p_game_id, jsonb_build_object('seat', p_seat));
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Read models
-- ---------------------------------------------------------------------------

create view public.game_summaries with (security_invoker = true) as
select
  g.*,
  coalesce((
    select json_agg(json_build_object(
      'seat', p.seat,
      'team', p.team,
      'user_id', p.user_id,
      'name', coalesce(pr.display_name, p.guest_name),
      'guest_name', p.guest_name,
      'username', pr.username,
      'avatar_url', pr.avatar_url,
      'avatar_color', pr.avatar_color
    ) order by p.seat)
    from public.game_players p left join public.profiles pr on pr.id = p.user_id
    where p.game_id = g.id
  ), '[]'::json) as players,
  public.game_seat_scores(g.id) as scores,
  (select count(*) from public.rounds r where r.game_id = g.id)::int as round_count,
  (select count(*) from public.game_likes l where l.game_id = g.id)::int as like_count,
  (select count(*) from public.game_comments c where c.game_id = g.id)::int as comment_count,
  exists (select 1 from public.game_likes l where l.game_id = g.id and l.user_id = auth.uid()) as liked_by_me
from public.games g;

create view public.player_stats with (security_invoker = true) as
select
  pr.id as user_id,
  count(distinct g.id) filter (where g.status = 'finished')::int as games_played,
  count(distinct g.id) filter (where g.status = 'finished' and g.winning_team = p.team)::int as wins,
  coalesce(sum(rs.rounds), 0)::int as rounds_played,
  coalesce(sum(rs.made), 0)::int as rounds_made,
  coalesce(max(rs.best_bid), 0)::int as best_bid
from public.profiles pr
left join public.game_players p on p.user_id = pr.id
left join public.games g on g.id = p.game_id
left join lateral (
  select count(*) as rounds,
         count(*) filter (where r.made[p.seat]) as made,
         max(r.bids[p.seat]) filter (where r.made[p.seat]) as best_bid
  from public.rounds r where r.game_id = p.game_id
) rs on true
group by pr.id;

create function public.my_games(p_limit int default 30) returns setof public.game_summaries
language sql stable set search_path = '' as $$
  select s.* from public.game_summaries s
  where s.created_by = auth.uid()
     or exists (select 1 from public.game_players p where p.game_id = s.id and p.user_id = auth.uid())
  order by (s.status = 'active') desc, s.updated_at desc
  limit p_limit
$$;

-- Public games played by people you follow, plus your own
create function public.feed(p_limit int default 30, p_before timestamptz default null) returns setof public.game_summaries
language sql stable set search_path = '' as $$
  select s.* from public.game_summaries s
  where s.visibility = 'public'
    and s.round_count > 0
    and (p_before is null or s.updated_at < p_before)
    and exists (
      select 1 from public.game_players p
      where p.game_id = s.id
        and (p.user_id = auth.uid()
             or p.user_id in (select f.followee_id from public.follows f where f.follower_id = auth.uid()))
    )
  order by s.updated_at desc
  limit p_limit
$$;

-- Recent public games from everyone, for people who don't follow anyone yet
create function public.discover(p_limit int default 30) returns setof public.game_summaries
language sql stable set search_path = '' as $$
  select s.* from public.game_summaries s
  where s.visibility = 'public' and s.round_count > 0
  order by s.updated_at desc
  limit p_limit
$$;

create function public.leaderboard(p_limit int default 50)
returns table (user_id uuid, username extensions.citext, display_name text, avatar_url text, avatar_color text,
               games_played int, wins int, rounds_played int, rounds_made int, best_bid int)
language sql stable set search_path = '' as $$
  select pr.id, pr.username, pr.display_name, pr.avatar_url, pr.avatar_color,
         st.games_played, st.wins, st.rounds_played, st.rounds_made, st.best_bid
  from public.player_stats st join public.profiles pr on pr.id = st.user_id
  where st.games_played > 0 and not pr.is_guest
  order by st.wins desc, (st.wins::numeric / nullif(st.games_played, 0)) desc nulls last, st.games_played desc
  limit p_limit
$$;

-- ---------------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------------

create function private.notify_added_to_game() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  owner uuid;
begin
  select created_by into owner from public.games where id = new.game_id;
  if new.user_id is not null and new.user_id <> owner
     and (tg_op = 'INSERT' or old.user_id is distinct from new.user_id)
     and auth.uid() is distinct from new.user_id then
    insert into public.notifications (user_id, type, actor_id, game_id, data)
    values (new.user_id, 'added_to_game', owner, new.game_id, jsonb_build_object('seat', new.seat));
  end if;
  return null;
end $$;

create trigger notify_added_to_game after insert or update of user_id on public.game_players
  for each row execute function private.notify_added_to_game();

create function private.notify_round() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, type, actor_id, game_id, data)
  select w.user_id, 'round', new.created_by, new.game_id, jsonb_build_object('round_no', new.round_no)
  from public.game_watchers w
  where w.game_id = new.game_id and w.user_id is distinct from new.created_by
    and not exists (select 1 from public.game_players p where p.game_id = new.game_id and p.user_id = w.user_id);
  return null;
end $$;

create trigger notify_round after insert on public.rounds
  for each row execute function private.notify_round();

create function private.notify_game_finished() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
begin
  if new.status = 'finished' and old.status <> 'finished' then
    -- Everyone at the table and everyone watching
    insert into public.notifications (user_id, type, actor_id, game_id, data)
    select distinct u, 'game_finished', actor, new.id, jsonb_build_object('winning_team', new.winning_team)
    from (
      select p.user_id as u from public.game_players p where p.game_id = new.id and p.user_id is not null
      union select w.user_id from public.game_watchers w where w.game_id = new.id
      union select new.created_by
    ) t
    where u is distinct from actor;

    -- Followers of the winners, for public games
    if new.visibility = 'public' then
      insert into public.notifications (user_id, type, actor_id, game_id, data)
      select distinct on (f.follower_id) f.follower_id, 'friend_won', p.user_id, new.id, '{}'::jsonb
      from public.game_players p
      join public.follows f on f.followee_id = p.user_id
      where p.game_id = new.id and p.team = new.winning_team
        and f.follower_id is distinct from actor
        and not exists (select 1 from public.game_players q where q.game_id = new.id and q.user_id = f.follower_id)
        and not exists (select 1 from public.game_watchers w where w.game_id = new.id and w.user_id = f.follower_id)
        and f.follower_id <> new.created_by;
    end if;
  end if;
  return null;
end $$;

create trigger notify_game_finished after update of status on public.games
  for each row execute function private.notify_game_finished();

create function private.notify_follow() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, type, actor_id) values (new.followee_id, 'new_follower', new.follower_id);
  return null;
end $$;

create trigger notify_follow after insert on public.follows
  for each row execute function private.notify_follow();

create function private.notify_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, type, actor_id, game_id, data)
  select distinct u, 'comment', new.user_id, new.game_id, jsonb_build_object('body', left(new.body, 120))
  from (
    select g.created_by as u from public.games g where g.id = new.game_id
    union select p.user_id from public.game_players p where p.game_id = new.game_id and p.user_id is not null
  ) t
  where u <> new.user_id;
  return null;
end $$;

create trigger notify_comment after insert on public.game_comments
  for each row execute function private.notify_comment();

create function private.notify_like() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, type, actor_id, game_id)
  select g.created_by, 'like', new.user_id, new.game_id
  from public.games g where g.id = new.game_id and g.created_by <> new.user_id;
  return null;
end $$;

create trigger notify_like after insert on public.game_likes
  for each row execute function private.notify_like();

-- Push delivery: each notification is handed to the `push` edge function.
-- Set private.settings 'push_url' and 'push_secret' to turn it on.
create table private.settings (key text primary key, value text not null);

create function private.deliver_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  url text := (select value from private.settings where key = 'push_url');
  secret text := (select value from private.settings where key = 'push_secret');
begin
  if url is not null and exists (select 1 from public.push_tokens where user_id = new.user_id) then
    perform net.http_post(
      url := url,
      body := jsonb_build_object('notification_id', new.id),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', coalesce(secret, ''))
    );
  end if;
  return null;
end $$;

create trigger deliver_push after insert on public.notifications
  for each row execute function private.deliver_push();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.push_tokens enable row level security;
alter table public.follows enable row level security;
alter table public.games enable row level security;
alter table public.game_players enable row level security;
alter table public.rounds enable row level security;
alter table public.game_likes enable row level security;
alter table public.game_comments enable row level security;
alter table public.game_watchers enable row level security;
alter table public.notifications enable row level security;

create policy "Profiles are public" on public.profiles for select using (true);
create policy "Edit your own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "Manage your own push tokens" on public.push_tokens for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "Follows are public" on public.follows for select using (true);
create policy "Follow as yourself" on public.follows for insert to authenticated
  with check (follower_id = auth.uid());
create policy "Unfollow as yourself" on public.follows for delete to authenticated
  using (follower_id = auth.uid());

-- Games are scoreboards meant to be shared by link; 'unlisted' only keeps them out of feeds
create policy "Games are readable by link" on public.games for select using (true);
create policy "Create games as yourself" on public.games for insert to authenticated
  with check (created_by = auth.uid());
create policy "Scorekeepers update games" on public.games for update to authenticated
  using (public.is_scorekeeper(id)) with check (public.is_scorekeeper(id));
create policy "Creators delete games" on public.games for delete to authenticated
  using (created_by = auth.uid());

create policy "Seats are readable" on public.game_players for select using (true);
create policy "Creators manage seats" on public.game_players for all to authenticated
  using (exists (select 1 from public.games g where g.id = game_id and g.created_by = auth.uid()))
  with check (exists (select 1 from public.games g where g.id = game_id and g.created_by = auth.uid()));

create policy "Rounds are readable" on public.rounds for select using (true);
create policy "Scorekeepers add rounds" on public.rounds for insert to authenticated
  with check (public.is_scorekeeper(game_id));
create policy "Scorekeepers undo rounds" on public.rounds for delete to authenticated
  using (public.is_scorekeeper(game_id));

create policy "Likes are public" on public.game_likes for select using (true);
create policy "Like as yourself" on public.game_likes for insert to authenticated with check (user_id = auth.uid());
create policy "Unlike as yourself" on public.game_likes for delete to authenticated using (user_id = auth.uid());

create policy "Comments are public" on public.game_comments for select using (true);
create policy "Comment as yourself" on public.game_comments for insert to authenticated with check (user_id = auth.uid());
create policy "Delete your own comments" on public.game_comments for delete to authenticated using (user_id = auth.uid());

create policy "See your own watches" on public.game_watchers for select to authenticated using (user_id = auth.uid());
create policy "Watch as yourself" on public.game_watchers for insert to authenticated with check (user_id = auth.uid());
create policy "Stop watching" on public.game_watchers for delete to authenticated using (user_id = auth.uid());

create policy "Read your notifications" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "Mark your notifications read" on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke execute on function public.claim_seat(uuid, smallint) from anon;

-- Column-level limits on top of the row policies
revoke update on public.profiles from anon, authenticated;
grant update (username, display_name, avatar_url, avatar_color, bio, city) on public.profiles to authenticated;
revoke update on public.games from anon, authenticated;
grant update (title, visibility, status, target_score, pending_bids) on public.games to authenticated;
revoke update on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;
revoke update on public.rounds from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Realtime and storage
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table public.games, public.game_players, public.rounds,
  public.game_comments, public.notifications;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

create policy "Avatars are public" on storage.objects for select using (bucket_id = 'avatars');
create policy "Upload your own avatar" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Replace your own avatar" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Delete your own avatar" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
