'use client';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useStore } from 'zustand';
import { getAuthStore, type AuthStore } from '../stores/auth';

const AuthContext = createContext<AuthStore | null>(null);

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
  return <AuthContext.Provider value={store}>{children}</AuthContext.Provider>;
}

export function useAuthStore<T>(select: (state: ReturnType<AuthStore['getState']>) => T): T {
  const store = useContext(AuthContext);
  if (!store) throw new Error('AuthProvider is required');
  return useStore(store, select);
}
