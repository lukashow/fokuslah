'use client';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { WebSocketClient } from '../lib/realtime';
import { focusSessionKeys } from '../features/focus-sessions/keys';
import { analyticsKeys } from '../features/analytics/keys';
import { calendarKeys } from '../features/calendar/hooks';
import { getAuthStore } from '../stores/auth';
import { useAuthStore } from './auth-provider';

interface RealtimeContextValue {
  /** The single authenticated socket; `null` on anonymous pages or before it loads. */
  socket: WebSocketClient | null;
  connected: boolean;
  /** The socket id the API uses to resolve `isHost` for focus-session commands. */
  connectionId: string | undefined;
}

const RealtimeContext = createContext<RealtimeContextValue>({
  socket: null,
  connected: false,
  connectionId: undefined,
});

/** Feature components read the shared connection instead of opening a second one. */
export function useRealtimeSocket(): RealtimeContextValue {
  return useContext(RealtimeContext);
}

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const token = useAuthStore(({ session }) => session?.accessToken);
  const queries = useQueryClient();
  const [socket, setSocket] = useState<WebSocketClient | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    setSocket(null);
    setConnected(false);
    if (!token) return;
    let active = true;
    let created: WebSocketClient | undefined;
    // Anonymous landing pages do not even load the transport. A late import after logout
    // must not connect with stale credentials.
    void import('../lib/realtime').then(({ createRealtimeSocket }) => {
      if (!active || getAuthStore().getState().session?.accessToken !== token) return;
      const client = createRealtimeSocket(token);
      created = client;
      const onConnect = () => {
        setConnected(true);
        // Realtime events are change notifications: a reconnect always re-fetches.
        void queries.invalidateQueries();
      };
      const onDisconnect = () => setConnected(false);
      // users.md §7: refresh profile/preferences/goals in every open tab.
      const onUserUpdated = () => {
        // Preferences/goal changes are not edits to registered installations,
        // site lists or preset definitions. Their own mutations maintain them.
        void queries.invalidateQueries({
          predicate: ({ queryKey: k }) =>
            !(
              k[0] === 'blocking' ||
              (k[0] === 'catalog' &&
                typeof k[2] === 'string' &&
                (['distractions', 'web-allowlist'].includes(k[2]) ||
                  k[2].startsWith('blocking-presets:')))
            ),
        });
      };
      // focus-sessions FR-SES-04: the REST query remains the source of truth.
      const onSessionUpdated = () => {
        void queries.invalidateQueries({ queryKey: focusSessionKeys.all });
        void queries.invalidateQueries({ queryKey: ['tasks'] });
        // FR-ANL-02: a late distraction flush recomputes daily/hourly stats and
        // emits `session:updated` (not `session:ended`), so analytics must refresh.
        void queries.invalidateQueries({ queryKey: analyticsKeys.all });
      };
      // FR-CAL-08: any calendar mutation or finished placement refetches the view.
      const onCalendarUpdated = () => {
        void queries.invalidateQueries({ queryKey: calendarKeys.all });
      };
      const onSessionEnded = () => {
        void queries.invalidateQueries({ queryKey: focusSessionKeys.all });
        void queries.invalidateQueries({ queryKey: ['tasks'] });
        // features/analytics.md §7: stat-backed analytics refresh after a session.
        void queries.invalidateQueries({ queryKey: analyticsKeys.all });
      };
      client.on('connect', onConnect);
      client.on('disconnect', onDisconnect);
      client.on('user:updated', onUserUpdated);
      client.on('session:updated', onSessionUpdated);
      client.on('session:ended', onSessionEnded);
      client.on('calendar:updated', onCalendarUpdated);
      setSocket(client);
      client.connect();
    });
    return () => {
      active = false;
      if (created) {
        created.off('connect');
        created.off('disconnect');
        created.off('user:updated');
        created.off('session:updated');
        created.off('session:ended');
        created.off('calendar:updated');
        created.disconnect();
      }
      setSocket(null);
      setConnected(false);
    };
  }, [token, queries]);

  const value = useMemo<RealtimeContextValue>(
    () => ({ socket, connected, connectionId: connected ? socket?.id : undefined }),
    [socket, connected],
  );

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}
