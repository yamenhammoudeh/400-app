-- Spell out what each API role may do instead of relying on default privileges.
-- Newer Supabase versions (self-hosted, and new cloud projects) no longer grant
-- table access to anon/authenticated automatically. Row-level security still
-- decides which rows each person can see or change.

grant usage on schema public to anon, authenticated, service_role;

-- Reading: games, scores, profiles and the social side are public (RLS filters private rows)
grant select on all tables in schema public to anon, authenticated;

-- Writing: RLS policies limit these to the right people (scorekeepers, owners, ...)
grant insert, delete on public.games, public.game_players, public.rounds, public.follows,
  public.game_likes, public.game_comments, public.game_watchers, public.push_tokens
  to authenticated;
grant update on public.push_tokens to authenticated;
-- Scorekeepers may rename a guest seat (RLS limits who)
grant update (guest_name) on public.game_players to authenticated;
grant usage on all sequences in schema public to authenticated;

-- Functions used by RPCs and inside policies
grant execute on all functions in schema public to anon, authenticated;
revoke execute on function public.claim_seat(uuid, smallint) from anon;

-- Column defaults that call into the private schema run as the inserting user
grant usage on schema private to authenticated;
grant execute on function private.generate_game_code() to authenticated;

-- The push function and admin tools use the service role
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
