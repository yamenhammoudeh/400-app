import { useEffect, useState } from 'react';

import { unreadCount } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth';

export function useUnreadCount() {
  const { userId } = useAuth();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!userId) return;
    const refresh = () => unreadCount().then(setCount).catch(() => {});
    refresh();
    const channel = supabase
      .channel(`notifications:${userId}:${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, refresh)
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  return userId ? count : 0;
}
