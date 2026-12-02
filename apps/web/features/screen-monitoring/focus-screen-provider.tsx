'use client';
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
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
import { useRealtimeSocket } from '@/providers/realtime-provider';
import { SocketBinding } from './socket-binding';
const LeaseContext = createContext<ScreenLease | null>(null);
export const BindingContext = createContext<BindingSource>(browserBinding);
export function FocusScreenProvider({ children }: { children: ReactNode }) {
  const [lease] = useState(() => new ScreenLease());
  const { socket } = useRealtimeSocket();
  const source = useMemo(() => {
    const owner = () => getAuthStore().getState().session?.userId;
    return socket ? new SocketBinding(socket, owner, () => lease.hasLiveShare(owner())) : null;
  }, [socket, lease]);
  useLayoutEffect(() => {
    if (!source) return;
    const detach = source.start();
    const drop = lease.subscribe(source.syncShare);
    return () => {
      drop();
      detach();
    };
  }, [source, lease]);
  useEffect(() => {
    const stop = () => {
      lease.clear();
      source?.releaseBound();
    };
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
  }, [lease, source]);
  return (
    <BindingContext.Provider value={source ?? browserBinding}>
      <LeaseContext.Provider value={lease}>{children}</LeaseContext.Provider>
    </BindingContext.Provider>
  );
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
  const { owner, connection, sessionId, shareToken } = scope;
  useEffect(() => {
    if (enabled && owner && connection) {
      const scope = {
        owner,
        connection,
        ...(sessionId ? { sessionId } : {}),
        ...(shareToken ? { shareToken } : {}),
      };
      if (source.watch) return source.watch(scope);
      source.refresh(scope);
    }
  }, [enabled, owner, connection, sessionId, shareToken, source]);
  const binding = useSyncExternalStore(
    enabled ? source.subscribe : idle,
    () => (enabled && scope.owner && scope.connection ? source.read(scope) : unavailable),
    () => unavailable,
  );
  return { source, binding };
}
