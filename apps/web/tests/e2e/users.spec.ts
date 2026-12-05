import { expect, test, type Page } from '@playwright/test';

import { verifyBlockingDisabled } from './fixtures/blocking-disabled';
import { enabled as browserEnabled } from './fixtures/blocking-network';

const mailpit = process.env.PLAYWRIGHT_MAILPIT_URL ?? 'http://127.0.0.1:1';
const password = 'focus1234';

interface MailpitMessage {
  ID: string;
  To: Array<{ Address: string }>;
  Text: string;
}

async function waitForVerificationLink(email: string): Promise<string> {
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
      const full = (await detail.json()) as MailpitMessage;
      const body = (full.Text ?? '').replace(/=\n/g, '').replace(/=3D/g, '=');
      const link = body.match(/https?:\/\/[^\s"'<>]+token=[^\s"'<>]+/);
      if (link) return link[0];
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`No verification mail for ${email} within 30 s.`);
}

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
}

/** Registers through the UI, verifies through the mailed link, and lands in onboarding. */
async function registerAndVerify(page: Page): Promise<string> {
  const email = uniqueEmail('m1-03-web');
  await page.goto('/en/register');
  await page.getByLabel(/Email/i).fill(email);
  await page.getByLabel(/display name/i).fill('M1-03 Web');
  await page.getByLabel(/^Password \(8\+ characters, a letter and a digit\)$/i).fill(password);
  await page.getByLabel(/confirm password/i).fill(password);
  await page.getByLabel(/terms/i).check();
  await page.getByRole('button', { name: /create account/i }).click();
  await expect(page.getByRole('heading', { name: /check your inbox/i })).toBeVisible();

  const link = await waitForVerificationLink(email);
  const token = new URL(link).searchParams.get('token');
  await page.goto(`/en/verify-email?token=${token}`);
  // The panel consumes the token and opens a fresh session at onboarding.
  await expect(page).toHaveURL(/\/en\/onboarding/, { timeout: 15_000 });
  return email;
}

async function login(page: Page, email: string, locale = 'en'): Promise<void> {
  await page.goto(`/${locale}/login`);
  await page.getByLabel(/Email/i).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: /^sign in$/i }).click();
}

test('M1-03: the onboarding wizard completes category, goals and first session', async ({
  page,
}) => {
  await registerAndVerify(page);

  await expect(page.getByRole('heading', { name: /Welcome to Fokuslah!/ })).toBeVisible();

  await page.getByRole('button', { name: 'Student' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByLabel(/Daily focus target in minutes/i)).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(
    page.getByRole('heading', { name: /When does focus come naturally/i }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(
    page.getByRole('heading', { name: /Stay in flow across your devices/i }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();
  await page.getByRole('button', { name: 'Skip for now' }).click();

  await expect(page.getByRole('heading', { name: 'Privacy review' })).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await page.getByRole('button', { name: 'Complete setup' }).click();

  await page.getByRole('button', { name: 'Jump straight to home' }).click();
  await expect(page).toHaveURL(/\/en\/dashboard/, { timeout: 15_000 });
});

test.use({ trace: 'off' }); // Real login, refresh cookies and mailbox links are never traced here.
test(
  'M1-03: signing out ends the session and logging in resumes onboarding' +
    (browserEnabled ? '' : '; M7-05 default off'),
  async ({ page, baseURL }) => {
    const email = await registerAndVerify(page);
    await expect(page.getByRole('heading', { name: /Welcome to Fokuslah!/ })).toBeVisible();

    await page.getByRole('button', { name: 'Student' }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByLabel(/Daily focus target in minutes/i)).toBeVisible();

    // The focused wizard has no global header. Sign out from the app shell.
    await page.goto('/en/settings/preferences');
    await expect(page.getByRole('combobox', { name: 'Theme', exact: true })).toBeVisible();
    const [logoutResponse] = await Promise.all([
      page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === '/api/v1/auth/logout' &&
          response.request().method() === 'POST',
      ),
      page.getByRole('button', { name: /sign ?out/i }).click(),
    ]);
    expect(logoutResponse.status()).toBe(204);
    await expect(page).toHaveURL(/\/en\/login/);

    let loginResult: { status: number; accessToken?: string } | undefined;
    if (!browserEnabled) {
      // Read the real API response before allowing the browser to transition away.
      await page.route(
        '**/api/v1/auth/login',
        async (route) => {
          const response = await route.fetch();
          loginResult = { status: response.status() };
          if (response.ok()) {
            const { accessToken } = (await response.json()) as { accessToken: string };
            loginResult.accessToken = accessToken;
          }
          await route.fulfill({ response });
        },
        { times: 1 },
      );
    }
    await login(page, email);
    await expect(page).toHaveURL(/\/en\/onboarding/);
    await expect(page.getByLabel(/Daily focus target in minutes/i)).toBeVisible();
    if (!browserEnabled) {
      await test.step('M7-05 default off: hidden route, no blocking traffic, authenticated API disabled', async () => {
        expect(loginResult?.status).toBe(200);
        const accessToken = loginResult?.accessToken;
        if (!accessToken) throw new Error('Login did not issue an access token');
        await verifyBlockingDisabled(page, baseURL ?? '', accessToken);
      });
    }
  },
);

test('M1-03: the language preference changes the route and survives a reload', async ({ page }) => {
  await registerAndVerify(page);
  await page.goto('/en/settings/preferences');
  await page.getByRole('combobox', { name: 'Language', exact: true }).click();
  await page.getByRole('option', { name: 'Bahasa Melayu', exact: true }).click();
  await expect(page).toHaveURL(/\/ms\/settings\/preferences/);
  await expect(page.getByRole('heading', { name: 'Keutamaan' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Keutamaan' })).toBeVisible();
});

test('AC-USR-09: a preference change reaches another open tab within two seconds', async ({
  page,
  context,
}) => {
  await registerAndVerify(page);

  const settings = context.pages()[0] ?? page;
  await settings.goto('/en/settings/preferences');
  await expect(settings.getByRole('combobox', { name: 'Theme', exact: true })).toHaveText('System');

  const other = await context.newPage();
  await other.goto('/en/settings/preferences');
  await expect(other.getByRole('combobox', { name: 'Theme', exact: true })).toHaveText('System');

  await settings.getByRole('combobox', { name: 'Theme', exact: true }).click();
  await settings.getByRole('option', { name: 'Dark', exact: true }).click();
  await expect(other.getByRole('combobox', { name: 'Theme', exact: true })).toHaveText('Dark', {
    timeout: 2000,
  });
});
