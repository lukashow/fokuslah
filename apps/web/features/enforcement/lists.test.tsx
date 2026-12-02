import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import {
  useCreateDistractionTarget,
  useDistractionTargetList,
} from '@/features/screen-monitoring/api/distractions';
import {
  useAddAllowedDomain,
  useCopyAllowedSites,
  useDeleteAllowedDomain,
  useSitePresets,
  useWebAllowlist,
} from './list-api';

const calls = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), DELETE: vi.fn() }));
const auth = vi.hoisted(() => ({ owner: 'alice' }));
vi.mock('@/lib/api-client', () => ({ api: calls }));
vi.mock('@/providers/auth-provider', () => ({
  useAuthStore: (select: (state: { session: { userId: string } | null }) => unknown) =>
    select({ session: auth.owner ? { userId: auth.owner } : null }),
}));
const timestamps = { createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' };
const id = '40000000-0000-4000-8000-000000000001';
function harness() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return {
    client,
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  };
}
afterEach(cleanup);
beforeEach(() => {
  vi.resetAllMocks();
  auth.owner = 'alice';
});
describe('M7-05 browser site lists', () => {
  it('keeps a signed-out page idle; requests only the chosen site kind and excludes inactive/unrelated presets', async () => {
    const preset = {
      ...timestamps,
      id,
      kind: 'ALLOWLIST_SITES',
      nameKey: 'presets.writing',
      key: 'writing',
      items: ['example.com'],
      isActive: true,
      category: null,
      sortOrder: 0,
    };
    calls.GET.mockResolvedValue({
      data: [preset, { ...preset, isActive: false }, { ...preset, kind: 'ANDROID_ALLOWED_APPS' }],
    });
    auth.owner = '';
    const query = renderHook(() => useSitePresets('ALLOWLIST_SITES'), harness());
    expect(calls.GET).not.toHaveBeenCalled();
    auth.owner = 'alice';
    query.rerender();
    await waitFor(() => expect(query.result.current.isSuccess).toBe(true));
    expect(query.result.current.data).toEqual([preset]);
    expect(calls.GET.mock.calls).toEqual([
      ['/presets', { params: { query: { kind: 'ALLOWLIST_SITES' } } }],
    ]);
  });
  it('uses owner-scoped cache keys and the dedicated allowlist endpoints for every write, including atomic preset copy', async () => {
    const ctx = harness();
    const aliceKey = ['catalog', 'alice', 'web-allowlist'];
    const bobKey = ['catalog', 'bob', 'web-allowlist'];
    ctx.client.setQueryData(bobKey, []);
    const entry = { ...timestamps, id, domain: 'example.com', presetId: null };
    calls.GET.mockResolvedValue({ data: [entry] });
    calls.POST.mockResolvedValue({ data: entry });
    calls.DELETE.mockResolvedValue({ data: undefined });
    const hooks = renderHook(
      () => ({
        list: useWebAllowlist(),
        add: useAddAllowedDomain(),
        copy: useCopyAllowedSites(),
        remove: useDeleteAllowedDomain(),
      }),
      ctx,
    );
    await waitFor(() => expect(hooks.result.current.list.data).toEqual([entry]));
    expect(ctx.client.getQueryData(aliceKey)).toEqual([entry]);
    await act(async () => {
      await hooks.result.current.add.mutateAsync('example.com');
      await hooks.result.current.copy.mutateAsync(id);
      await hooks.result.current.remove.mutateAsync(id);
    });
    expect(calls.POST.mock.calls).toEqual([
      ['/web-allowlist', { body: { domain: 'example.com' } }],
      ['/web-allowlist/from-preset', { body: { presetId: id } }],
    ]);
    expect(calls.DELETE.mock.calls).toEqual([
      ['/web-allowlist/{id}', { params: { path: { id } } }],
    ]);
    expect(calls.GET).toHaveBeenCalledTimes(4);
    expect(ctx.client.getQueryState(bobKey)?.isInvalidated).toBe(false);
  });
  it('a website edit refreshes just that personal list, not presets or the other mounted list', async () => {
    calls.GET.mockResolvedValue({ data: [] });
    calls.POST.mockResolvedValue({ data: {} });
    const q = renderHook(
      () => ({
        targetRows: useDistractionTargetList(),
        allowRows: useWebAllowlist(),
        targetPresets: useSitePresets('DISTRACTION_SITES'),
        allowPresets: useSitePresets('ALLOWLIST_SITES'),
        addTarget: useCreateDistractionTarget(),
        addAllowed: useAddAllowedDomain(),
      }),
      harness(),
    );
    await waitFor(() =>
      expect(
        [
          q.result.current.targetRows,
          q.result.current.allowRows,
          q.result.current.targetPresets,
          q.result.current.allowPresets,
        ].every((x) => x.isSuccess),
      ).toBe(true),
    );
    calls.GET.mockClear();
    await act(() =>
      q.result.current.addTarget.mutateAsync({
        type: 'DOMAIN',
        category: 'OTHER',
        value: 'example.org',
      }),
    );
    expect(calls.GET.mock.calls.map(([path]) => path)).toEqual(['/distraction-targets']);
    calls.GET.mockClear();
    await act(() => q.result.current.addAllowed.mutateAsync('example.net'));
    expect(calls.GET.mock.calls.map(([path]) => path)).toEqual(['/web-allowlist']);
  });
});
