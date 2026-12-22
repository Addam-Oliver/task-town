import { useEffect } from 'react';
import { supabase } from './supabase';

/**
 * Tells you when this account's data changed on any screen, usually within a second.
 * The message only says which part changed. It also calls back after every (re)connection,
 * because changes made while the connection was gone are not repeated.
 */
export function useSync(userId: string, changed: (part: 'board' | 'score') => void) {
  useEffect(() => {
    let stopped = false;
    let retry: number | undefined;
    let channel: ReturnType<typeof supabase.channel> | undefined;

    const connect = () => {
      channel = supabase.channel(`user:${userId}`, { config: { private: true } })
        .on('broadcast', { event: 'changed' }, ({ payload }) => changed(payload?.part === 'score' ? 'score' : 'board'))
        .subscribe((status) => {
          if (stopped) return;
          if (status === 'SUBSCRIBED') { changed('board'); changed('score'); }
          // Lost connections come back by themselves. A channel closed by the server does not.
          if (status === 'CLOSED') {
            clearTimeout(retry);
            retry = window.setTimeout(connect, 5000);
          }
        });
    };
    connect();
    return () => {
      stopped = true;
      clearTimeout(retry);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [userId, changed]);
}
