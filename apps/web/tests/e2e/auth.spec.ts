import { expect, test } from '@playwright/test';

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
async function waitForVerificationLink(email: string): Promise<string> {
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
        const link = body.match(/https?:\/\/[^\s"'<>]+token=[^\s"'<>]+/);
        if (link) return link[0];
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`No verification mail for ${email} within 30 s.`);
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
  await page.getByLabel(/password/i).fill(password);
  await page.getByLabel(/terms/i).check();
  await page.getByRole('button', { name: /create account/i }).click();

  // Registered: the pending-verification page with resend cooldown.
  await expect(page.getByRole('heading', { name: /check your inbox/i })).toBeVisible();

  // The mailed link carries the token; verify through the web route so the
  // browser receives the session cookie on the web origin.
  const link = await waitForVerificationLink(email);
  const token = new URL(link).searchParams.get('token');
  expect(token).toBeTruthy();
  await page.goto(`/en/verify-email?token=${token}`);
  await expect(page.getByRole('heading', { name: /welcome to fokuslah/i })).toBeVisible();

  // Logout ends the session; login returns the verified user to the app.
  await page.getByRole('button', { name: /sign ?out/i }).click();
  await expect(page).toHaveURL(/\/en\/login/);
  await page.getByLabel(/Email/i).fill(email);
  await page.getByLabel(/password/i).fill(password);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await expect(page).toHaveURL(/\/en\/(onboarding|dashboard)/);
  await request.dispose();
});
