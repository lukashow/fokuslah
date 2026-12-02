import { describe, expect, it, vi } from 'vitest';
import { createPrivateSites } from '../src/shared/monitoring/private-sites';
import { permits } from '../src/shared/sender';

describe('owner-private exclusions on this installation', () => {
  it('only options can read or replace canonical explicitly entered domains, with owner isolation', async () => {
    let owner: string | null = 'one';
    const store: Record<string, unknown> = {},
      invalidate = vi.fn();
    const prefs = createPrivateSites(
      {
        get: async (k) => ({ [k]: store[k] }),
        set: async (v) => {
          Object.assign(store, v);
        },
        remove: vi.fn(async () => undefined),
      },
      () => owner,
      invalidate,
    );
    expect(prefs.has('example.com')).toBeUndefined();
    const initial = await prefs.read();
    if (!initial) throw new Error('fixture');
    expect(await prefs.replace(initial.revision, ['example.com', 'example.com'])).toMatchObject({
      domains: ['example.com'],
    });
    expect(await prefs.replace(initial.revision, [])).toBeNull();
    expect(prefs.has('example.com')).toBe(true);
    const first = await prefs.read();
    if (!first) throw new Error('fixture');
    const second = await prefs.replace(first.revision, [...first.domains, 'example.org']);
    if (!second) throw new Error('fixture');
    expect(await prefs.replace(first.revision, [])).toBeNull();
    expect(await prefs.replace(second.revision, ['example.org'])).toMatchObject({
      domains: ['example.org'],
    });
    expect(prefs.has('example.com')).toBe(false);
    expect(prefs.has('example.org')).toBe(true);
    owner = 'two';
    expect(prefs.has('example.com')).toBeUndefined();
    expect(await prefs.read()).toMatchObject({ domains: [] });
    owner = null;
    expect(await prefs.read()).toBeNull();
    expect(prefs.has('example.com')).toBeUndefined();
    expect(invalidate).toHaveBeenCalled();
    for (const page of [null, 'popup', 'blocked'] as const)
      expect(permits(page, { type: 'PRIVATE_SITES_READ' })).toBe(false);
    expect(permits('options', { type: 'PRIVATE_SITES_READ' })).toBe(true);
  });
});
