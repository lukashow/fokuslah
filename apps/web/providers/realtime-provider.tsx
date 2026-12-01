'use client';
import { type ReactNode, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { WebSocketClient } from '../lib/realtime';
import { getAuthStore } from '../stores/auth';
import { useAuthStore } from './auth-provider';

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const token = useAuthStore(({ session }) => session?.accessToken);
  const queries = useQueryClient();

  useEffect(() => {
    if (!token) return;
    let active = true;
    let socket: WebSocketClient | undefined;
    // Anonymous landing pages do not even load the transport. A late import after logout
    // must not connect with stale credentials. Feature WPs add typed event handlers.
    void import('../lib/realtime').then(({ createRealtimeSocket }) => {
      if (!active || getAuthStore().getState().session?.accessToken !== token) return;
      socket = createRealtimeSocket(token);
      socket.on('connect', refetch);
      // users.md §7: refresh profile/preferences/goals in every open tab. Realtime
      // events are change notifications; the REST query stays the source of truth.
      socket.on('user:updated', refetch);
      socket.connect();
    });
    function refetch() {
      void queries.invalidateQueries();
    }
    return () => {
      active = false;
      socket?.off('connect', refetch);
      socket?.off('user:updated', refetch);
      socket?.disconnect();
    };
  }, [token, queries]);

  return children;
}
