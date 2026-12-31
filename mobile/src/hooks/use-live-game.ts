import { useCallback, useEffect, useRef, useState } from 'react';

import { getGameByCode, getRounds } from '@/lib/api';
import { errorMessage, supabase } from '@/lib/supabase';
import type { GameSummary, RoundRow } from '@/lib/types';

/** A game and its rounds, kept up to date as anyone at the table saves a round. */
export function useLiveGame(code: string) {
  const [game, setGame] = useState<GameSummary | null>(null);
  const [rounds, setRounds] = useState<RoundRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    const result = await Promise.resolve().then(async () => {
      const summary = await getGameByCode(code);
      return { summary, rounds: summary ? await getRounds(summary.id) : [] };
    }).catch((e: unknown) => ({ error: errorMessage(e) }));
    if ('error' in result) {
      setError(result.error);
    } else if (!result.summary) {
      setNotFound(true);
    } else {
      setGame(result.summary);
      setRounds(result.rounds);
      setError(null);
    }
    setLoading(false);
  }, [code]);

  // The screen is keyed by code, so this runs once per game
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  const gameId = game?.id;
  useEffect(() => {
    if (!gameId) return;
    // Several rows change per round; coalesce them into one reload
    const schedule = () => {
      if (pending.current) clearTimeout(pending.current);
      pending.current = setTimeout(load, 150);
    };
    const channel = supabase
      .channel(`game:${gameId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'games', filter: `id=eq.${gameId}` }, schedule)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_players', filter: `game_id=eq.${gameId}` }, schedule)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'rounds', filter: `game_id=eq.${gameId}` }, schedule)
      .subscribe((status) => {
        // Catch up on anything missed while the connection was down
        if (status === 'SUBSCRIBED') schedule();
      });
    return () => {
      if (pending.current) clearTimeout(pending.current);
      supabase.removeChannel(channel);
    };
  }, [gameId, load]);

  return { game, rounds, error, loading, notFound, reload: load, setGame, setRounds };
}
