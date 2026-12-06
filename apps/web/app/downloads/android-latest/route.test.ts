import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NextRequest } from 'next/server';
import { GET } from './route';

function makeRequest(url: string): NextRequest {
  return { nextUrl: new URL(url) } as unknown as NextRequest;
}

describe('GET /downloads/android-latest', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('redirects to latest release full APK by default and standard APK when edition=standard', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      new Response(
        JSON.stringify({
          assets: [
            {
              name: 'SHA256SUMS.txt',
              browser_download_url: 'https://github.com/lukashow/fokuslah/releases/download/v0.2.0/SHA256SUMS.txt',
            },
            {
              name: 'fokuslah-standard-v0.2.0.apk',
              browser_download_url: 'https://github.com/lukashow/fokuslah/releases/download/v0.2.0/fokuslah-standard-v0.2.0.apk',
            },
            {
              name: 'fokuslah-full-v0.2.0.apk',
              browser_download_url: 'https://github.com/lukashow/fokuslah/releases/download/v0.2.0/fokuslah-full-v0.2.0.apk',
            },
          ],
        }),
        { status: 200 },
      ),
    );

    const fullRes = await GET(makeRequest('https://fokuslah.lukas.how/downloads/android-latest'));
    expect(fullRes.status).toBe(307);
    expect(fullRes.headers.get('location')).toBe(
      'https://github.com/lukashow/fokuslah/releases/download/v0.2.0/fokuslah-full-v0.2.0.apk',
    );

    const stdRes = await GET(
      makeRequest('https://fokuslah.lukas.how/downloads/android-latest?edition=standard'),
    );
    expect(stdRes.status).toBe(307);
    expect(stdRes.headers.get('location')).toBe(
      'https://github.com/lukashow/fokuslah/releases/download/v0.2.0/fokuslah-standard-v0.2.0.apk',
    );
  });

  it('falls back to legacy android-release tag when releases/latest returns 404', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('Not Found', { status: 404 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            assets: [
              {
                name: 'app-release.apk',
                browser_download_url: 'https://github.com/lukashow/fokuslah/releases/download/android-release/app-release.apk',
              },
            ],
          }),
          { status: 200 },
        ),
      );

    const res = await GET(makeRequest('https://fokuslah.lukas.how/downloads/android-latest'));
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe(
      'https://github.com/lukashow/fokuslah/releases/download/android-release/app-release.apk',
    );
  });
});
