import type { Page } from '@playwright/test';

export const counts = new WeakMap<Page, Map<string, number>>();
export const enabled = ['true', '1'].includes(
  process.env.NEXT_PUBLIC_FEATURE_BROWSER_ENFORCEMENT ?? '',
);
export function networkChecks(page: Page, origin: string) {
  const perPath = new Map<string, number>();
  counts.set(page, perPath);
  const prohibited = new Set<string>(),
    blockingReads = new Set<string>(),
    throttled = new Set<string>();
  const inspect = (raw: string) => {
    const url = new URL(raw);
    if (!['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) return;
    if (url.protocol === 'ws:') url.protocol = 'http:';
    if (url.protocol === 'wss:') url.protocol = 'https:';
    const path = url.pathname;
    if (
      url.origin !== origin &&
      !(
        url.origin === 'http://127.0.0.1:4317' &&
        path === '/socket.io/' &&
        url.searchParams.get('EIO') === '4'
      )
    )
      prohibited.add(url.origin + path);
    if (
      /^\/api\/v1\/(?:android-|pairings?(?:\/|$)|lockdown)/.test(path) ||
      /ANDROID|DISTRACTING_APPS/.test(url.searchParams.get('kind') ?? '')
    )
      prohibited.add(path);
    if (
      /^\/api\/v1\/(?:enforcement\/|web-allowlist|distraction-targets|devices\/browser-installations)/.test(
        path,
      )
    )
      blockingReads.add(path);
  };
  page.context().on('request', (r) => {
    inspect(r.url());
    const u = new URL(r.url());
    if (u.origin === origin && u.pathname.startsWith('/api/v1/')) {
      const key =
        r.method() +
        ' ' +
        u.pathname.replace(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi, ':id');
      perPath.set(key, (perPath.get(key) ?? 0) + 1);
    }
  });
  page.on('websocket', (s) => inspect(s.url()));
  page.on('response', (response) => {
    const resource = new URL(response.url()).pathname.match(
      /^\/api\/v1\/(distraction-targets|web-allowlist|presets|enforcement|users|focus-sessions)(?:\/|$)/,
    )?.[1];
    if (resource && response.status() === 429) throttled.add(resource);
  });
  return { prohibited, blockingReads, throttled };
}
