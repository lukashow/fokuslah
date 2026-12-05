import { expect, test } from '@playwright/test';
import { createDb, mediaAssetSeeds, mediaAssets } from '@fokuslah/db';
import { TERMS_VERSION } from '@fokuslah/shared';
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

test('PRV-09: final OAuth helper response has no-referrer @smoke', async ({ request }) => {
  // Unknown assets cannot reach an upstream provider, even in a Firebase-enabled build.
  const response = await request.get('/__/auth/fixture-not-an-asset');
  expect(response.status()).toBe(404);
  expect(response.headers()['referrer-policy']).toBe('no-referrer');
});

test('CR-0029: the email action response is isolated and private @smoke', async ({ request }) => {
  const enabled = process.env.NEXT_PUBLIC_FEATURE_FIREBASE_AUTH === 'true';
  const action = await request.get('/en/auth/action?mode=verifyEmail&oobCode=synthetic');
  expect(action.status()).toBe(enabled ? 200 : 404);
  expect(action.headers()['referrer-policy']).toBe('no-referrer');
  expect(action.headers()['cache-control']).toContain('no-store');
  expect(
    action.headers()['content-security-policy']?.includes('identitytoolkit.googleapis.com'),
  ).toBe(enabled);
  const neighbor = await request.get('/en/auth/action/unknown');
  expect(neighbor.status()).toBe(404);
  expect(neighbor.headers()['content-security-policy']).not.toContain(
    'identitytoolkit.googleapis.com',
  );
});

test('PRV-09: Firebase auth uses an isolated document in both navigation directions @smoke', async ({
  context,
  page,
  baseURL,
}) => {
  test.skip(
    process.env.NEXT_PUBLIC_FEATURE_FIREBASE_AUTH !== 'true',
    'Requires a synthetic Firebase-enabled Web build',
  );
  const firstParty = new URL(baseURL ?? '').origin;
  const nonAuthExternal: string[] = [];
  let watchNonAuth = true;
  // Guard fixture builds against sending any request to the live provider.
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    const providerHelper = url.pathname.startsWith('/__/auth/');
    if (url.origin !== firstParty || providerHelper) {
      if (watchNonAuth) nonAuthExternal.push(url.origin + (providerHelper ? '/__/auth/' : ''));
      return route.abort();
    }
    return route.continue();
  });
  const landing = await page.goto('/en');
  expect(landing?.headers()['content-security-policy']).not.toContain(
    'identitytoolkit.googleapis.com',
  );
  await page.evaluate(() => {
    document.documentElement.dataset.prvRoot = 'landing';
  });

  watchNonAuth = false;
  const entered = page.waitForResponse(
    (response) =>
      response.request().isNavigationRequest() && new URL(response.url()).pathname === '/en/login',
  );
  await page.locator('a[href="/en/login"]').first().click();
  expect((await entered).headers()['content-security-policy']).toContain(
    'identitytoolkit.googleapis.com',
  );
  await expect(page.locator('html')).not.toHaveAttribute('data-prv-root');
  await page.evaluate(() => {
    document.documentElement.dataset.prvRoot = 'firebase';
  });

  const exited = page.waitForResponse(
    (response) =>
      response.request().isNavigationRequest() && new URL(response.url()).pathname === '/en',
  );
  await page.getByRole('link', { name: 'Fokuslah!', exact: true }).click();
  expect((await exited).headers()['content-security-policy']).not.toContain(
    'identitytoolkit.googleapis.com',
  );
  watchNonAuth = true;
  await expect(page.locator('html')).not.toHaveAttribute('data-prv-root');
  await expect(page.locator('iframe[src*="/__/auth/"]')).toHaveCount(0);
  expect(nonAuthExternal).toEqual([]);
});

// Extend this journey when login, dashboard, calendar, monitoring, analytics and settings
// actually ship. No mocks for future pages or blanket localhost/CDN allowlists.
test('PRV-09: the three public landings and their assets contact only the serving origin @smoke', async ({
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

test('PRV-09: an authenticated YouTube background contacts only the API and youtube-nocookie @smoke', async ({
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
  await context.route('**/*', (route) => {
    const request = route.request();
    if (inspect(request.url())) return route.abort();
    // Verify the runtime's opt-in embed origin without running YouTube's own page.
    if (new URL(request.url()).origin === youtubeOrigin)
      return route.fulfill({ status: 200, contentType: 'text/html', body: '<html></html>' });
    return route.continue();
  });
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
  if (process.env.NEXT_PUBLIC_FEATURE_FIREBASE_AUTH === 'true') {
    // This fixture enables only Web UI; the local API still accepts legacy seed accounts.
    const response = await page.request.post('/api/v1/auth/register', {
      data: {
        email,
        displayName: 'PRV 09',
        password: 'focus1234',
        acceptTerms: true,
        termsVersion: TERMS_VERSION,
      },
    });
    expect(response.status()).toBe(201);
  } else {
    await page.goto('/en/register');
    await page.getByLabel(/Email/i).fill(email);
    await page.getByLabel(/display name/i).fill('PRV 09');
    await page.getByLabel(/^Password \(8\+ characters, a letter and a digit\)$/i).fill('focus1234');
    await page.getByLabel(/confirm password/i).fill('focus1234');
    await page.getByLabel(/terms/i).check();
    await page.getByRole('button', { name: /create account/i }).click();
    await expect(page).toHaveURL(/\/en\/verify-email\/pending$/);
  }
  const link = await waitForVerificationLink(email);
  await page.goto(`/en/verify-email?token=${new URL(link).searchParams.get('token')}`);
  await expect(page).toHaveURL(/\/en\/onboarding/, { timeout: 15_000 });

  // The ambience editor synchronizes its draft from the restored preferences.
  const preferences = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/api/v1/users/me/preferences' &&
      response.request().method() === 'GET' &&
      response.ok(),
  );
  await page.goto('/en/settings/ambience');
  await preferences;
  await expect(page.getByRole('button', { name: 'Guitar inspiration', exact: true })).toBeVisible();
  await page.getByLabel('YouTube link').fill('https://youtu.be/dQw4w9WgXcQ');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText('Saved video: dQw4w9WgXcQ')).toBeVisible();
  await page.getByRole('link', { name: 'Dashboard' }).first().click();
  await expect(page).toHaveURL(/\/en\/dashboard$/);
  await expect(page.locator('iframe[src*="youtube-nocookie.com/embed/"]')).toHaveCount(0);
  // Since the scene-only backdrop move, the dashboard never loads this third party.
  await page.getByRole('link', { name: 'Focus', exact: true }).first().click();
  await page.getByRole('button', { name: 'Start session' }).click();
  await expect(page).toHaveURL(/\/en\/focus\/session\/[0-9a-f-]+$/);
  await expect(
    page.locator(
      '[class~="opacity-100"] > [data-testid="scene-backdrop"] iframe[src*="youtube-nocookie.com/embed/dQw4w9WgXcQ"]',
    ),
  ).toHaveCount(1);
  await expect.poll(() => allowedSeen.has(youtubeOrigin)).toBe(true);
  expect([...external]).toEqual([]);
  expect(await page.locator('html').getAttribute('data-blocked-origin')).toBeNull();
});
