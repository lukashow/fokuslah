import { expect, test } from '@playwright/test';
import { TERMS_VERSION } from '@fokuslah/shared';
import { seedWebPasswordOwner } from './fixtures/password-owner';

/**
 * Existing legacy accounts still verify through a mailed link and enter onboarding.
 *
 * The API webServer (127.0.0.1:4317) runs against the real test Postgres,
 * Redis and Mailpit (see playwright.config.ts env). Mailpit is polled over
 * HTTP; no password, hash or raw token is ever asserted from logs.
 */

const mailpit = process.env.PLAYWRIGHT_MAILPIT_URL ?? 'http://127.0.0.1:1';

interface MailpitSummary {
  ID: string;
  To: Array<{ Address: string }>;
}

interface MailpitMessage {
  ID: string;
  To: Array<{ Address: string }>;
  Text: string;
}

/** Polls Mailpit until the verification mail for `email` arrives; returns its link. */
async function waitForMailedLink(email: string, path: string): Promise<string> {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    const response = await fetch(`${mailpit}/api/v1/messages?limit=50`);
    if (!response.ok) throw new Error(`Mailpit unreachable: ${response.status}`);
    const { messages } = (await response.json()) as { messages: MailpitSummary[] };
    for (const message of messages) {
      if (message.To.some((to) => to.Address === email)) {
        const detail = await fetch(`${mailpit}/api/v1/message/${message.ID}`);
        if (!detail.ok) continue;
        const full = (await detail.json()) as MailpitMessage;
        // Quoted-printable soft breaks and =3D escapes.
        const body = (full.Text ?? '').replace(/=\n/g, '').replace(/=3D/g, '=');
        for (const [link] of body.matchAll(/https?:\/\/[^\s"'<>]+token=[^\s"'<>]+/g)) {
          if (new URL(link).pathname.endsWith(path)) return link;
        }
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`No mail carrying a ${path} link within 30 s.`);
}

test('existing password account verifies through its mailed link and reaches onboarding', async ({
  page,
  request,
}) => {
  const email = `m1-01-web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
  const password = 'focus1234';

  const { accessToken } = await seedWebPasswordOwner(request, {
    email,
    password,
    displayName: 'Web E2E',
    verified: false,
  });
  const queued = await request.post('/api/v1/auth/resend-verification', {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  expect(queued.status()).toBe(202);

  // The mailed link carries the token; verify through the web route so the
  // browser receives the session cookie on the web origin.
  const link = await waitForMailedLink(email, '/verify-email');
  const token = new URL(link).searchParams.get('token');
  expect(token).toBeTruthy();
  await page.goto(`/en/verify-email?token=${token}`);
  // M1-03 replaced the placeholder: verification opens the onboarding wizard.
  await expect(page).toHaveURL(/\/en\/onboarding/);
  await expect(page.getByRole('heading', { name: /^Welcome to Fokuslah!/ })).toBeVisible();

  await request.dispose();
});

test('AC-AUTH-12: legacy password recovery stays on legacy login with Firebase Web enabled @smoke', async ({
  baseURL,
  context,
  page,
  request,
}) => {
  test.skip(
    process.env.NEXT_PUBLIC_FEATURE_FIREBASE_AUTH !== 'true',
    'Requires a synthetic Firebase-enabled Web build',
  );
  const origin = new URL(baseURL ?? '').origin;
  await context.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  );
  const email = `legacy-reset-${crypto.randomUUID()}@example.test`;
  const initial = 'legacyOriginal12';
  const updated = 'legacyUpdated34';
  await seedWebPasswordOwner(request, { email, password: initial, displayName: 'Legacy recovery' });

  await page.goto('/en/reset-password');
  await page.getByRole('link', { name: 'Request a new link' }).click();
  await expect(page).toHaveURL(/\/en\/forgot-password\?legacy=1$/);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByText('If an account exists, we sent a reset link.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute(
    'href',
    '/en/login?legacy=1',
  );
  const mailedReset = await waitForMailedLink(email, '/reset-password');
  const resetToken = new URL(mailedReset).searchParams.get('token');
  expect(resetToken).toBeTruthy();
  await page.goto(`/en/reset-password?token=${resetToken}`);
  await page.getByLabel('New password', { exact: true }).fill(updated);
  await page.getByLabel('Confirm password', { exact: true }).fill(updated);
  const response = page.waitForResponse(
    (candidate) => new URL(candidate.url()).pathname === '/api/v1/auth/reset-password',
  );
  await page.getByRole('button', { name: 'Set new password' }).click();
  expect((await response).status()).toBe(204);
  await expect(page).toHaveURL(/\/en\/login\?reset=success&legacy=1$/);
  await expect(page.getByRole('status')).toHaveText(
    'Password updated. Sign in with your new password.',
  );

  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(initial);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByText('Incorrect email or password.', { exact: true })).toBeVisible();
  await page.getByLabel('Password', { exact: true }).fill(updated);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/en\/onboarding$/);
});

test('CR-0046: Register has no password form, and direct password signup is retired', async ({
  page,
  request,
}) => {
  await page.goto('/en/register');
  await expect(page.getByRole('button', { name: /continue with google/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /continue with github/i })).toBeVisible();
  await expect(page.locator('input[type="email"], input[type="password"]')).toHaveCount(0);
  const email = `cr0046-retired-${crypto.randomUUID()}@example.test`;
  const response = await request.post('/api/v1/auth/register', {
    data: {
      email,
      password: 'focus1234',
      displayName: 'Retired signup',
      acceptTerms: true,
      termsVersion: TERMS_VERSION,
    },
  });
  expect(response.status()).toBe(404);
  expect(await response.json()).toMatchObject({ error: { code: 'FEATURE_DISABLED' } });
  expect(
    (await request.post('/api/v1/auth/login', { data: { email, password: 'focus1234' } })).status(),
  ).toBe(401);
});

test('CR-0046: the Web form signs in with the shared token without requesting mail @smoke', async ({
  page,
  request,
  baseURL,
}) => {
  if (!baseURL) throw new Error('Missing loopback test base URL');
  const email = `shared-web-${crypto.randomUUID()}@example.test`;
  const owner = await seedWebPasswordOwner(request, {
    email,
    password: 'focus1234',
    displayName: 'Shared token E2E',
  });
  const issued = await request.post('/api/v1/auth/extension-login-token', {
    headers: { authorization: `Bearer ${owner.accessToken}`, origin: new URL(baseURL).origin },
    data: { intent: 'GENERATE' },
  });
  expect(issued.status()).toBe(201);
  const { token } = (await issued.json()) as { token: string };
  const retiredEmailRequests: string[] = [];
  page.on('request', (entry) => {
    const path = new URL(entry.url()).pathname;
    if (path.startsWith('/api/v1/auth/firebase/email/')) retiredEmailRequests.push(path);
  });
  await page.goto('/en/login');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Sign-in token', { exact: true }).fill(token);
  const result = page.waitForResponse(
    (entry) =>
      new URL(entry.url()).pathname === '/api/v1/auth/login' && entry.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  const response = await result;
  expect(response.status()).toBe(200);
  expect((await response.json()).user.id).toBe(owner.user.id);
  await expect(page).toHaveURL(/\/en\/onboarding/);
  expect(retiredEmailRequests).toEqual([]);
});
