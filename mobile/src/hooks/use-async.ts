import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';

import { errorMessage } from '@/lib/supabase';

type State<T> = { key: string; data: T | null; error: string | null };

/**
 * Loads data whenever `deps` change, reloads quietly when the screen comes back
 * into focus, and supports pull-to-refresh.
 */
export function useAsync<T>(load: () => Promise<T>, deps: unknown[], options: { enabled?: boolean } = {}) {
  const enabled = options.enabled ?? true;
  const key = JSON.stringify(deps);
  const [state, setState] = useState<State<T>>({ key: '', data: null, error: null });
  const [tick, setTick] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const runLoad = useEffectEvent(load);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    runLoad().then(
      (data) => !cancelled && setState({ key, data, error: null }),
      (e) => !cancelled && setState((s) => ({ key, data: s.key === key ? s.data : null, error: errorMessage(e) })),
    ).finally(() => !cancelled && setRefreshing(false));
    return () => {
      cancelled = true;
    };
  }, [enabled, key, tick]);

  const focusedOnce = useRef(false);
  useFocusEffect(useCallback(() => {
    if (focusedOnce.current) setTick((t) => t + 1);
    focusedOnce.current = true;
  }, []));

  const current = state.key === key;
  return {
    data: current ? state.data : null,
    error: current ? state.error : null,
    loading: enabled && !current,
    refreshing,
    setData: (data: T) => setState({ key, data, error: null }),
    refresh: () => {
      setRefreshing(true);
      setTick((t) => t + 1);
    },
    reload: () => setTick((t) => t + 1),
  };
}
