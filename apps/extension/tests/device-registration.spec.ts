import { createApiClient } from '@fokuslah/sdk';
import { describe, expect, it, vi } from 'vitest';
import { registerSignedInBrowser } from '../src/shared/device-registration';

const deviceId = '12bb2a3b-a76f-44de-878b-893726282dd7';
const identity = { platform: 'CHROME', name: 'Study browser' } as const;
const apiBase = 'https://fokuslah.example/api/v1';

function context(saved: Record<string, string> = {}) {
  const local = {
    get: vi.fn(async (key: string) => ({ [key]: saved[key] })),
    set: vi.fn(async (values: Record<string, string>) => {
      Object.assign(saved, values);
    }),
  };
  return { storage: { local }, runtime: { getManifest: () => ({ version: '1.2.3' }) } };
}

function sdk(transport: (request: Request) => Promise<Response>) {
  return createApiClient({
    baseUrl: apiBase,
    getAccessToken: () => 'test-token',
    refresh: async () => null,
    onAuthFailure: () => {},
    fetch: transport,
  });
}

const success = (platform: 'CHROME' | 'FIREFOX' = 'CHROME') =>
  Response.json(
    {
      id: deviceId,
      type: 'BROWSER_EXTENSION',
      platform,
      name: identity.name,
      appVersion: '1.2.3',
      capabilities: [],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      lastSeenAt: '2026-01-01T00:00:00.000Z',
      revokedAt: null,
    },
    { status: 201 },
  );

describe('post-login browser registration (FR-DEV-05 / AC-DEV-10)', () => {
  it('does not read or create installation state while signed out', async () => {
    const browser = context();
    expect(await registerSignedInBrowser(null, browser, identity)).toBeNull();
    expect(browser.storage.local.get).not.toHaveBeenCalled();
    expect(browser.storage.local.set).not.toHaveBeenCalled();
  });

  it.each(['CHROME', 'FIREFOX'] as const)(
    'uses only the signed SDK request and local identity on %s',
    async (platform) => {
      const saved: Record<string, string> = {};
      const browser = context(saved);
      const observed = vi.fn(async (request: Request) => {
        expect(request.method).toBe('POST');
        expect(request.url).toBe(apiBase + '/devices');
        expect(request.headers.get('authorization')).toBe('Bearer test-token');
        expect(request.headers.get('x-client-type')).toBe('EXTENSION');
        expect(await request.json()).toEqual({
          type: 'BROWSER_EXTENSION',
          platform,
          name: identity.name,
          appVersion: '1.2.3',
          installationId: saved.installationId,
        });
        return success(platform);
      });
      const client = sdk(observed);
      const register = (b: typeof browser) =>
        registerSignedInBrowser(client, b, { ...identity, platform });
      const [first, second] = await Promise.all([register(browser), register(browser)]);
      expect(first?.id).toBe(deviceId);
      expect(second?.id).toBe(deviceId);
      expect(browser.storage.local.set).toHaveBeenCalledTimes(1);
      expect(Object.keys(saved)).toEqual(['installationId']);
      expect(saved.installationId).toMatch(/^[0-9a-f-]{36}$/);
      // Fresh background and storage facade, backed by the same extension-local data.
      const restarted = context(saved);
      await register(restarted);
      expect(restarted.storage.local.set).not.toHaveBeenCalled();
      expect(observed).toHaveBeenCalledTimes(3);
    },
  );

  it('keeps the original installation after an HTTP failure and propagates the server code', async () => {
    const saved: Record<string, string> = {};
    const browser = context(saved);
    const observed = vi
      .fn(async () => success())
      .mockResolvedValueOnce(
        Response.json(
          { error: { code: 'FEATURE_DISABLED', message: 'Disabled' } },
          { status: 404 },
        ),
      );
    const client = sdk(observed);
    await expect(registerSignedInBrowser(client, browser, identity)).rejects.toMatchObject({
      error: { code: 'FEATURE_DISABLED' },
    });
    const original = saved.installationId;
    await registerSignedInBrowser(client, browser, identity);
    expect(saved.installationId).toBe(original);
    expect(browser.storage.local.set).toHaveBeenCalledTimes(1);
  });

  it('sends nothing when it cannot persist an ID, and can retry after storage recovers', async () => {
    const browser = context();
    browser.storage.local.set.mockRejectedValueOnce(new Error('Storage unavailable'));
    const transport = vi.fn(async () => success()),
      client = sdk(transport);
    await expect(registerSignedInBrowser(client, browser, identity)).rejects.toThrow(
      'Storage unavailable',
    );
    expect(transport).not.toHaveBeenCalled();
    await registerSignedInBrowser(client, browser, identity);
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it('does not replace a corrupt stored ID with a different device', async () => {
    const browser = context({ installationId: 'not-a-uuid' });
    const transport = vi.fn(async () => success());
    await expect(registerSignedInBrowser(sdk(transport), browser, identity)).rejects.toThrow(
      'Invalid stored installation ID',
    );
    expect(browser.storage.local.set).not.toHaveBeenCalled();
    expect(transport).not.toHaveBeenCalled();
  });

  it('does not treat an empty success response as a registered device', async () => {
    await expect(
      registerSignedInBrowser(
        sdk(async () => new Response(null, { status: 204 })),
        context(),
        identity,
      ),
    ).rejects.toThrow('Registration response missing');
  });
});
