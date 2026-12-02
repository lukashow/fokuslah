import { describe, expect, it, vi } from 'vitest';
import { createExtensionApi } from '../src/shared/api';
import { createSessionDisplay } from '../src/shared/session';
import { memoryArea as area } from './fixtures/memory-store';
const reply = (access: string, refresh: string) =>
  Response.json({
    accessToken: access,
    refreshToken: refresh,
    user: { id: 'owner', preferences: { locale: 'ms' } },
  });
describe('extension authentication', () => {
  it('uses the EXTENSION header, stores access in session only and rotates concurrently just once', async () => {
    const local = area(),
      session = area();
    const transport = vi.fn(async (r: Request) => {
      expect(r.headers.get('x-client-type')).toBe('EXTENSION');
      expect(r.redirect).toBe('error');
      if (r.url.endsWith('/login')) return reply('first-access', 'first-refresh');
      expect(await r.json()).toEqual({ refreshToken: 'first-refresh' });
      return reply('new-access', 'new-refresh');
    });
    const api = createExtensionApi('https://focus.test/api/v1', local, session, transport);
    await api.login('member@example.org', 'secret');
    expect(JSON.stringify(await local.get('fokuslah.auth.identity'))).not.toContain('first-access');
    expect(JSON.stringify(await session.get('fokuslah.auth.access'))).not.toContain(
      'first-refresh',
    );
    const cold = createExtensionApi('https://focus.test/api/v1', local, area(), transport);
    await cold.load();
    expect(cold.owner()).toBe('owner');
    expect(cold.token()).toBeNull();
    expect(await Promise.all([cold.refresh(), cold.refresh()])).toEqual([
      'new-access',
      'new-access',
    ]);
    expect(transport).toHaveBeenCalledTimes(2);
  });
  it('preserves identity across transient offline failure, purges credentials on revoked refresh', async () => {
    const transport = vi
      .fn<(r: Request) => Promise<Response>>()
      .mockResolvedValueOnce(reply('access', 'refresh'))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(new Response(null, { status: 401 }));
    const store = area(),
      session = area(),
      api = createExtensionApi('https://focus.test/api/v1', store, session, transport);
    await api.login('member@example.org', 'secret');
    await expect(api.refresh()).rejects.toThrow('offline');
    expect(api.owner()).toBe('owner');
    await expect(api.refresh()).rejects.toBeDefined();
    expect(api.owner()).toBeNull();
    expect(api.token()).toBeNull();
  });
  it('displays server-offset running and frozen paused clocks without leaking task/user metadata', () => {
    let local = 1000;
    const timer = createSessionDisplay(() => local);
    const session = {
      id: crypto.randomUUID(),
      name: 'Study',
      status: 'ACTIVE',
      currentPhase: 'FOCUS',
      runState: 'RUNNING',
      phasePlannedSeconds: 60,
      phaseElapsedSeconds: 5,
      runStateChangedAt: new Date(20000).toISOString(),
      serverTime: new Date(25000).toISOString(),
      tasks: ['private'],
    };
    expect(timer.update(session)).toBe(true);
    expect(timer.remaining()).toBe(50);
    local += 2000;
    expect(timer.remaining()).toBe(48);
    expect(timer.read()).not.toHaveProperty('tasks');
    expect(timer.update({ ...session, runState: 'PAUSED' })).toBe(false);
    local += 9000;
    expect(timer.remaining()).toBe(55);
    timer.update(null);
    expect(timer.remaining()).toBeNull();
  });
});
