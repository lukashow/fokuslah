'use client';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useStore } from 'zustand';
import { api } from '../lib/api-client';
import { getAuthStore, type AuthStore } from '../stores/auth';

const AuthContext = createContext<AuthStore | null>(null);

function hasAuthHint(): boolean {
  if (typeof document === 'undefined') return false;
  return document.cookie.split(';').some((part) => part.trim() === 'fk_auth=1');
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [store] = useState(getAuthStore);
  const queries = useQueryClient();
  // A credential refresh keeps the same user's cache. A logout/account switch must not.
  useEffect(
    () =>
      store.subscribe(({ session }, previous) => {
        if (session?.userId !== previous.session?.userId) queries.clear();
      }),
    [queries, store],
  );
  // The access token lives in memory only; a reload restores it once from the httpOnly
  // refresh cookie so authenticated pages do not flash an empty state. The readable
  // `fk_auth` hint is the only signal that a session may exist, so anonymous pages
  // never make an auth request (PRV-09, M0-07 landing contract).
  // `restored` lets AuthGate hold authenticated pages until this settles, so no request
  // leaves without the restored token (a signed-out 401 is never replayed under a login).
  useEffect(() => {
    if (store.getState().session || !hasAuthHint()) {
      store.getState().markRestored();
      return;
    }
    let active = true;
    type RefreshResult = {
      data?: { accessToken: string; accessTokenExpiresAt: string; user: { id: string } };
    };
    const refresh = api.POST('/auth/refresh', {}) as unknown as Promise<RefreshResult>;
    void refresh
      .then(({ data }) => {
        if (!active || !data || getAuthStore().getState().session) return;
        store.getState().setSession({
          accessToken: data.accessToken,
          accessTokenExpiresAt: data.accessTokenExpiresAt,
          userId: data.user.id,
        });
      })
      .catch(() => {
        // A failed restore leaves the visitor signed out; the gate must still open.
      })
      .finally(() => {
        if (active) store.getState().markRestored();
      });
    return () => {
      active = false;
    };
  }, [store]);
  return <AuthContext.Provider value={store}>{children}</AuthContext.Provider>;
}

export function useAuthStore<T>(select: (state: ReturnType<AuthStore['getState']>) => T): T {
  const store = useContext(AuthContext);
  if (!store) throw new Error('AuthProvider is required');
  return useStore(store, select);
}
