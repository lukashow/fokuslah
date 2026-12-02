import { expect, test } from '@playwright/test';
import { createDb, mediaAssetSeeds, mediaAssets } from '@fokuslah/db';
import { landings } from './locales';

test.beforeAll(async () => {
  const database = process.env.PLAYWRIGHT_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!database) return;
  const connection = createDb(database);
  try {
    await connection.db
      .insert(mediaAssets)
      .values(mediaAssetSeeds)
      .onConflictDoNothing({ target: mediaAssets.id });
  } finally {
    await connection.close();
  }
});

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

async function waitForVerificationLink(email: string): Promise<string> {
  const mailpit = process.env.PLAYWRIGHT_MAILPIT_URL ?? 'http://127.0.0.1:1';
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    const list = await fetch(`${mailpit}/api/v1/messages?limit=50`);
    if (!list.ok) throw new Error(`Mailpit unreachable: ${list.status}`);
    const { messages } = (await list.json()) as {
      messages: Array<{ ID: string; To: Array<{ Address: string }> }>;
    };
    for (const message of messages) {
      if (!message.To.some((to) => to.Address === email)) continue;
      const detail = await fetch(`${mailpit}/api/v1/message/${message.ID}`);
      if (!detail.ok) continue;
      const full = (await detail.json()) as { Text: string };
      const body = (full.Text ?? '').replace(/=\n/g, '').replace(/=3D/g, '=');
      const link = body.match(/https?:\/\/[^\s"'<>]+token=[^\s"'<>]+/);
      if (link) return link[0];
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`No verification mail for ${email} within 30 s.`);
}

test('PRV-09: an authenticated YouTube background contacts only the API and youtube-nocookie', async ({
  context,
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL ?? '').origin;
  const apiOrigin = `http://127.0.0.1:${process.env.PLAYWRIGHT_API_PORT ?? '4317'}`;
  const youtubeOrigin = 'https://www.youtube-nocookie.com';
  const allowed = new Set([apiOrigin, youtubeOrigin]);
  const external = new Set<string>();
  const allowedSeen = new Set<string>();
  function inspect(value: string) {
    const url = new URL(value);
    if (!['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) return false;
    if (url.protocol === 'ws:') url.protocol = 'http:';
    if (url.protocol === 'wss:') url.protocol = 'https:';
    if (url.origin === origin) return false;
    if (allowed.has(url.origin)) {
      allowedSeen.add(url.origin);
      return false;
    }
    external.add(url.origin);
    return true;
  }
  context.on('request', (request) => inspect(request.url()));
  page.on('websocket', (socket) => inspect(socket.url()));
  await context.route('**/*', (route) =>
    inspect(route.request().url()) ? route.abort() : route.continue(),
  );
  await context.addInitScript(
    (allowlist: string[]) => {
      document.addEventListener('securitypolicyviolation', (event) => {
        try {
          const url = new URL(event.blockedURI);
          if (!allowlist.includes(url.origin) && url.origin !== location.origin) {
            document.documentElement.dataset.blockedOrigin = url.origin;
          }
        } catch {
          // Non-URL violations are outside PRV-09.
        }
      });
    },
    [...allowed],
  );

  const email = `prv09-${Date.now()}@example.test`;
  await page.goto('/en/register');
  await page.getByLabel(/Email/i).fill(email);
  await page.getByLabel(/display name/i).fill('PRV 09');
  await page.getByLabel(/^Password \(8\+ characters, a letter and a digit\)$/i).fill('focus1234');
  await page.getByLabel(/confirm password/i).fill('focus1234');
  await page.getByLabel(/terms/i).check();
  await page.getByRole('button', { name: /create account/i }).click();
  const link = await waitForVerificationLink(email);
  await page.goto(`/en/verify-email?token=${new URL(link).searchParams.get('token')}`);
  await expect(page).toHaveURL(/\/en\/onboarding/, { timeout: 15_000 });

  await page.goto('/en/settings/ambience');
  await expect(page.getByRole('button', { name: 'Guitar inspiration', exact: true })).toBeVisible();
  await page.getByLabel('YouTube link').fill('https://youtu.be/dQw4w9WgXcQ');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText('Saved video: dQw4w9WgXcQ')).toBeVisible();
  await page.getByRole('link', { name: 'Dashboard' }).first().click();
  await expect(page).toHaveURL(/\/en\/dashboard$/);
  await expect(page.locator('iframe[src*="youtube-nocookie.com/embed/"]')).toHaveCount(1);
  await expect.poll(() => allowedSeen.has(youtubeOrigin)).toBe(true);
  expect([...external]).toEqual([]);
  expect(await page.locator('html').getAttribute('data-blocked-origin')).toBeNull();
});
