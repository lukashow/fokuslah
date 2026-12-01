'use client';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { getAuthStore } from '@/stores/auth';
import { ScreenLease } from './screen-lease';
import {
  browserBinding,
  type BindingScope,
  type BindingSource,
  unavailable,
} from './browser-binding';
import { listenScreenStop } from './screen-consent';
const LeaseContext = createContext<ScreenLease | null>(null);
export const BindingContext = createContext<BindingSource>(browserBinding);
export function FocusScreenProvider({ children }: { children: ReactNode }) {
  const [lease] = useState(() => new ScreenLease());
  useEffect(() => {
    const stop = () => lease.clear();
    const off = getAuthStore().subscribe((a, b) => {
      if (a.session?.userId !== b.session?.userId) stop();
    });
    const unlisten = listenScreenStop(stop);
    window.addEventListener('pagehide', stop);
    return () => {
      window.removeEventListener('pagehide', stop);
      off();
      unlisten();
      stop();
    };
  }, [lease]);
  return <LeaseContext.Provider value={lease}>{children}</LeaseContext.Provider>;
}
export function useScreenLease(owner: string, session: string | null) {
  const lease = useContext(LeaseContext);
  if (!lease) throw new Error('FocusScreenProvider missing');
  const share = useSyncExternalStore(
    lease.subscribe,
    () => lease.for(owner, session),
    () => null,
  );
  return { lease, share };
}
const idle = () => () => undefined;
export function useBinding(scope: BindingScope, enabled: boolean) {
  const source = useContext(BindingContext);
  const binding = useSyncExternalStore(
    enabled ? source.subscribe : idle,
    () => (enabled && scope.owner && scope.connection ? source.read(scope) : unavailable),
    () => unavailable,
  );
  return { source, binding };
}
