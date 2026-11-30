import { expect, test } from '@playwright/test';
import { landings } from './locales';

// Extend this journey when login, dashboard, calendar, monitoring, analytics and settings
// actually ship. No mocks for future pages or blanket localhost/CDN allowlists.
test('PRV-09: the three public landings and their assets contact only the serving origin', async ({
  context,
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL ?? '').origin;
  const external = new Set<string>();
  const types = new Set<string>();
  const sockets: string[] = [];
  function inspect(value: string) {
    const url = new URL(value);
    if (!['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) return false;
    // The WebSocket equivalent of the serving HTTP origin is also first-party.
    if (url.protocol === 'ws:') url.protocol = 'http:';
    if (url.protocol === 'wss:') url.protocol = 'https:';
    if (url.origin === origin) return false;
    external.add(url.origin);
    return true;
  }
  context.on('request', (request) => {
    inspect(request.url());
    types.add(request.resourceType());
  });
  page.on('websocket', (socket) => {
    sockets.push(new URL(socket.url()).origin);
    inspect(socket.url());
  });
  // Also abort attempts, so a regressed build cannot send test traffic to an outside service.
  await context.route('**/*', (route) =>
    inspect(route.request().url()) ? route.abort() : route.continue(),
  );
  await context.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      try {
        const url = new URL(event.blockedURI);
        if (
          ['https:', 'http:', 'wss:', 'ws:'].includes(url.protocol) &&
          url.origin !== location.origin
        ) {
          document.documentElement.dataset.blockedOrigin = url.origin;
        }
      } catch {
        // Browser also reports non-URL violations, such as 'inline'.
      }
    });
  });
  for (const { locale, heading } of landings) {
    await page.goto('/' + locale);
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    // Wait for a hydration effect as well as HTML and fonts, including on a cold context.
    await expect
      .poll(() =>
        page.evaluate(
          async () => (await navigator.serviceWorker.getRegistration('/'))?.active?.state,
        ),
      )
      .toBe('activated');
    expect(await page.locator('html').getAttribute('data-blocked-origin')).toBeNull();
  }
  expect(types.has('font')).toBe(true);
  expect(types.has('script')).toBe(true);
  expect([...external]).toEqual([]);
  expect(sockets).toEqual([]); // Never connect on an anonymous M0 landing.
});
