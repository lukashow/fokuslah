'use client';
import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import type { EnforcementState, UpdateEnforcementSettingsInput } from '@fokuslah/schemas';
import { EnforcementSettingsSchema, EnforcementStateSchema } from '@fokuslah/schemas';
import { api } from '@/lib/api-client';
import { useCatalogOwner } from '@/lib/catalog-query';
import { useRealtimeSocket } from '@/providers/realtime-provider';
import { getAuthStore } from '@/stores/auth';

async function body<T>(request: Promise<{ data?: T; error?: unknown }>): Promise<T> {
  const response = await request;
  if (response.error) throw response.error;
  if (response.data === undefined) throw new Error('Missing browser settings response');
  return response.data;
}

/**
 * Wire format of `GET /devices/browser-installations`: the same rows as
 * `BrowserInstallationsSchema` but with ISO strings, since the server schema
 * decodes `Date` objects (API side) and cannot parse its own serialized
 * response.
 */
const BrowserInstallationsWireSchema = z.array(
  z.strictObject({
    id: z.uuid(),
    name: z.string(),
    platform: z.enum(['CHROME', 'FIREFOX']),
    appVersion: z.string(),
    lastSeenAt: z.iso.datetime(),
    online: z.boolean(),
  }),
);
const keys = (owner?: string) => ['blocking', owner] as const;
function useRead<T>(part: string, read: () => Promise<T>, enabled = true) {
  const owner = useCatalogOwner();
  return useQuery({
    queryKey: [...keys(owner), part],
    enabled: !!owner && enabled,
    queryFn: read,
    ...(part === 'state' && { structuralSharing: retainNewerPolicy }),
  });
}
/** TanStack also applies this when a delayed REST result races with a socket push. */
export function retainNewerPolicy(previous: unknown, incoming: unknown): unknown {
  if (
    previous &&
    incoming &&
    typeof previous === 'object' &&
    typeof incoming === 'object' &&
    'version' in previous &&
    'version' in incoming &&
    typeof previous.version === 'number' &&
    typeof incoming.version === 'number' &&
    previous.version > incoming.version
  )
    return previous;
  return incoming;
}
export const useBlockingSettings = (enabled = true) =>
  useRead(
    'settings',
    async () => {
      const request = await api.GET('/enforcement/settings', {});
      return {
        ...EnforcementSettingsSchema.parse(await body(Promise.resolve(request))),
        hasSavedSettings: request.response.headers.get('X-Fokuslah-Settings-Saved') !== '0',
      };
    },
    enabled,
  );
export const useBlockingState = () =>
  useRead('state', async () =>
    EnforcementStateSchema.parse(await body(api.GET('/enforcement/state', {}))),
  );
export const useBrowserInstallations = () =>
  useRead('installations', async () =>
    BrowserInstallationsWireSchema.parse(await body(api.GET('/devices/browser-installations', {}))),
  );
function useWrite<Input, Output>(
  part: 'settings' | 'state',
  write: (input: Input, signal: AbortSignal) => Promise<Output>,
) {
  const owner = useCatalogOwner();
  const cache = useQueryClient();
  return useMutation({
    // A previously clicked unlock must not be replayed after a disconnect or
    // account switch. The server still validates session state and local-day limits.
    networkMode: 'always',
    retry: false,
    mutationFn: async (input: Input) => {
      if (!owner || getAuthStore().getState().session?.userId !== owner || !navigator.onLine)
        throw new Error('No active browser session for this action');
      const controller = new AbortController();
      const stop = getAuthStore().subscribe((s) => {
        if (s.session?.userId !== owner) controller.abort();
      });
      try {
        return await write(input, controller.signal);
      } finally {
        stop();
      }
    },
    onSuccess: (value) => {
      if (!owner || getAuthStore().getState().session?.userId !== owner) return;
      const key = [...keys(owner), part];
      if (part === 'settings')
        cache.setQueryData(key, {
          ...EnforcementSettingsSchema.parse(value),
          hasSavedSettings: true,
        });
      else {
        const next = EnforcementStateSchema.parse(value);
        cache.setQueryData<EnforcementState>(key, (prev) =>
          prev && prev.version > next.version ? prev : next,
        );
      }
    },
  });
}
export function useSaveBlockingSettings() {
  return useWrite('settings', (input: UpdateEnforcementSettingsInput, signal) =>
    body(api.PATCH('/enforcement/settings', { body: input, signal })),
  );
}
export function useTemporaryUnlock() {
  return useWrite('state', (minutes: number, signal) =>
    body(api.POST('/enforcement/temporary-unlock', { body: { minutes }, signal })),
  );
}
export function useEmergencyUnlock() {
  return useWrite('state', (phrase: string, signal) =>
    body(api.POST('/enforcement/emergency-unlock', { body: { phrase }, signal })),
  );
}
export function useLiveBlockingSettings() {
  const owner = useCatalogOwner();
  const { socket } = useRealtimeSocket();
  const cache = useQueryClient();
  useEffect(() => {
    if (!owner || !socket) return;
    // The push *is* the versioned policy. An ACK is not a change of rules or a
    // registration and must not fan out reads to every open settings panel.
    const update = (raw: unknown) => {
      if (getAuthStore().getState().session?.userId !== owner) return;
      const checked = EnforcementStateSchema.safeParse(raw);
      if (!checked.success) return;
      const key = [...keys(owner), 'state'];
      const prev = cache.getQueryData<EnforcementState>(key);
      if (prev && prev.version >= checked.data.version) return;
      cache.setQueryData(key, checked.data);
      // Refresh configuration when revisiting; a focus transition doesn't
      // imply that the presets, installed browsers or site lists changed.
      void cache.invalidateQueries({
        queryKey: [...keys(owner), 'settings'],
        exact: true,
        refetchType: 'none',
      });
    };
    socket.on('enforcement:state', update);
    return () => {
      socket.off('enforcement:state', update);
    };
  }, [cache, owner, socket]);
}

/** Revoke one browser installation (settings remove, FR-DEV-07). */
export function useLogoutInstallation() {
  const owner = useCatalogOwner();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await api.DELETE('/devices/{id}', { params: { path: { id } } });
      if (error) throw error;
    },
    onSuccess: () => {
      if (!owner) return;
      void cache.invalidateQueries({ queryKey: [...keys(owner), 'installations'] });
    },
  });
}

/** Revoke every listed browser installation (logout from all devices). */
export function useLogoutAllInstallations() {
  const owner = useCatalogOwner();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await api.GET('/devices/browser-installations', {});
      if (error) throw error;
      const ids = BrowserInstallationsWireSchema.parse(data).map((row) => row.id);
      const results = await Promise.allSettled(
        ids.map((id) => api.DELETE('/devices/{id}', { params: { path: { id } } })),
      );
      const failed = results.filter((r) => r.status === 'rejected');
      if (failed.length) throw new Error(`Failed to remove ${failed.length} installation(s)`);
    },
    onSuccess: () => {
      if (!owner) return;
      void cache.invalidateQueries({ queryKey: [...keys(owner), 'installations'] });
    },
  });
}
