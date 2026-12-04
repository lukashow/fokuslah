import { expect, test } from '@playwright/test';
import { TERMS_VERSION } from '@fokuslah/shared';

/**
 * AC-AUTH-11: register → verify via the mailed link → onboarding page.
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

test('AC-AUTH-11: register, verify through the mailed link and reach onboarding', async ({
  page,
  request,
}) => {
  const email = `m1-01-web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
  const password = 'focus1234';

  await page.goto('/en/register');
  await page.getByLabel(/Email/i).fill(email);
  await page.getByLabel(/display name/i).fill('Web E2E');
  await page.getByLabel(/^Password \(8\+ characters, a letter and a digit\)$/i).fill(password);
  await page.getByLabel(/confirm password/i).fill(password);
  await page.getByLabel(/terms/i).check();
  await page.getByRole('button', { name: /create account/i }).click();

  // Registered: the pending-verification page with resend cooldown.
  await expect(page.getByRole('heading', { name: /check your inbox/i })).toBeVisible();

  // The mailed link carries the token; verify through the web route so the
  // browser receives the session cookie on the web origin.
  const link = await waitForMailedLink(email, '/verify-email');
  const token = new URL(link).searchParams.get('token');
  expect(token).toBeTruthy();
  await page.goto(`/en/verify-email?token=${token}`);
  // M1-03 replaced the placeholder: verification opens the onboarding wizard.
  await expect(page).toHaveURL(/\/en\/onboarding/);
  await expect(page.getByRole('heading', { name: 'Set up Fokuslah!' })).toBeVisible();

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
  const registered = await request.post('/api/v1/auth/register', {
    data: {
      email,
      password: initial,
      displayName: 'Legacy recovery',
      acceptTerms: true,
      termsVersion: TERMS_VERSION,
    },
  });
  expect(registered.status()).toBe(201);
  const verification = await waitForMailedLink(email, '/verify-email');
  const verified = await request.post('/api/v1/auth/verify-email', {
    data: {
      token: new URL(verification).searchParams.get('token'),
    },
  });
  expect(verified.status()).toBe(200);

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

test('AC-AUTH-01: register rejects a weak password and a mismatched confirmation', async ({
  page,
}) => {
  await page.goto('/en/register');
  const email = `weak-pw-${Date.now()}@example.test`;

  // Policy violation (no digit): blurring the confirm field surfaces the message.
  await page.getByLabel(/Email/i).fill(email);
  await page.getByLabel(/display name/i).fill('Weak PW');
  await page.getByLabel(/^Password \(8\+ characters, a letter and a digit\)$/i).fill('lettersonly');
  await page.getByLabel(/confirm password/i).fill('lettersonly');
  await page.getByLabel(/confirm password/i).blur();
  await expect(page.getByText('Password must be at least 8 characters')).toBeVisible();
  await page.getByLabel(/terms/i).check();
  await page.getByRole('button', { name: /create account/i }).click();
  // The client guard blocks the submit; no server call, page stays.
  await expect(page).toHaveURL(/\/en\/register/);

  // Mismatch: valid policy but a different confirmation.
  await page.getByLabel(/^Password \(8\+ characters, a letter and a digit\)$/i).fill('focus1234');
  await page.getByLabel(/confirm password/i).fill('different1');
  await page.getByLabel(/confirm password/i).blur();
  await expect(page.getByText('Passwords do not match.')).toBeVisible();
  await page.getByRole('button', { name: /create account/i }).click();
  await expect(page).toHaveURL(/\/en\/register/);

  // Matching valid passwords: the guard passes and the request proceeds.
  await page.getByLabel(/confirm password/i).fill('focus1234');
  await page.getByLabel(/confirm password/i).blur();
  await expect(page.getByText('Passwords do not match.')).toBeHidden();
});
