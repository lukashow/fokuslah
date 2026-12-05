import assert from 'node:assert/strict';
import { chromium, firefox } from '@playwright/test';

function localOrigin(value: string): string {
  const url = new URL(value);
  assert.equal(url.protocol, 'http:');
  assert.ok(['localhost', '127.0.0.1'].includes(url.hostname));
  assert.equal(url.origin, value);
  return url.origin;
}

const web = localOrigin(process.env.LOCAL_AUTH_SMOKE_WEB_URL ?? 'http://localhost:3000');
const emulator = localOrigin(process.env.LOCAL_AUTH_SMOKE_EMULATOR_URL ?? 'http://127.0.0.1:9099');
const allowed = [
  web,
  emulator,
  localOrigin(process.env.LOCAL_AUTH_SMOKE_API_URL ?? 'http://localhost:4000'),
];

async function codeFor(email: string, requestType: string): Promise<string> {
  const response = await fetch(emulator + '/emulator/v1/projects/demo-fokuslah/oobCodes');
  assert.equal(response.status, 200);
  const result = (await response.json()) as {
    oobCodes?: { email: string; requestType: string; oobCode: string }[];
  };
  const code = result.oobCodes?.find(
    (entry) => entry.email === email && entry.requestType === requestType,
  )?.oobCode;
  if (!code) throw new Error('No emulator email action was issued');
  return code;
}

async function smoke() {
  for (const [name, type] of [
    ['Chromium', chromium],
    ['Firefox', firefox],
  ] as const) {
    const browser = await type.launch();
    try {
      const context = await browser.newContext({ serviceWorkers: 'block' });
      const unexpected = new Set<string>();
      let exchanges = 0;
      const exchangeStatuses: number[] = [];
      context.on('response', (response) => {
        if (
          new URL(response.url()).pathname === '/api/v1/auth/firebase' &&
          response.request().method() === 'POST'
        )
          exchangeStatuses.push(response.status());
      });
      await context.route('**/*', async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        if (
          url.origin === web &&
          url.pathname === '/api/v1/auth/firebase' &&
          request.method() === 'POST'
        )
          exchanges++;
        if (
          url.origin === emulator &&
          new URL(request.frame().url()).pathname.endsWith('/onboarding')
        ) {
          unexpected.add('emulator request from onboarding');
          return route.abort();
        }
        if (allowed.includes(url.origin)) return route.fallback();
        unexpected.add(url.origin);
        return route.abort();
      });
      const originTab = await context.newPage();
      const email = 'email-action-' + name.toLowerCase() + '-' + Date.now() + '@example.test';
      await originTab.goto(web + '/en/register');
      await originTab.getByLabel('Email', { exact: true }).fill(email);
      await originTab.getByLabel('Password', { exact: true }).fill('Fixture123!pass');
      assert.equal(await originTab.getByLabel('Display name', { exact: true }).count(), 0);
      await originTab.getByRole('checkbox').check();
      await originTab.getByRole('button', { name: 'Create account', exact: true }).click();
      await originTab.getByRole('heading', { name: 'Check your inbox' }).waitFor();

      const linkTab = await context.newPage();
      const code = await codeFor(email, 'VERIFY_EMAIL');
      let headers: Record<string, string>;
      try {
        const response = await linkTab.goto(
          web + '/en/auth/action?mode=verifyEmail&lang=ms&oobCode=' + encodeURIComponent(code),
        );
        headers = response?.headers() ?? {};
      } catch {
        throw new Error('Could not open the verification action');
      }
      assert.equal(headers['referrer-policy'], 'no-referrer');
      assert.match(headers['cache-control'] ?? '', /no-store/);
      await originTab.waitForURL(/\/en\/onboarding$/, { timeout: 30_000 });
      await linkTab.waitForURL(/\/ms\/onboarding$/, { timeout: 30_000 });
      assert.equal(
        exchanges,
        1,
        'Only the original tab should exchange the pending identity; statuses: ' +
          exchangeStatuses.join(','),
      );
      assert.equal(
        await originTab.evaluate(() => sessionStorage.getItem('fokuslah-pending-email')),
        null,
      );
      await linkTab.close();

      const nameInput = originTab.getByLabel('Display name', { exact: true });
      await nameInput.waitFor();
      await originTab.reload();
      await nameInput.waitFor();
      await originTab.getByRole('button', { name: 'Sign out', exact: true }).click();
      await originTab.waitForURL(/\/en\/login$/);
      await originTab.goto(web + '/en/register');
      await originTab.getByLabel('Email', { exact: true }).fill(email);
      await originTab.getByLabel('Password', { exact: true }).fill('Fixture123!pass');
      assert.equal(await originTab.getByRole('checkbox').isChecked(), false);
      await originTab.getByRole('button', { name: 'Create account', exact: true }).click();
      await originTab.waitForURL(/\/en\/onboarding$/);
      await nameInput.fill('Email Action');
      await originTab.getByRole('button', { name: 'Next', exact: true }).click();
      const category = originTab.getByRole('button', { name: 'Student', exact: true });
      await category.waitFor();
      await originTab.reload();
      await category.waitFor();
      assert.equal(await nameInput.count(), 0);

      const reset = await browser.newContext({ serviceWorkers: 'block' });
      await reset.route('**/*', (route) => {
        if (allowed.includes(new URL(route.request().url()).origin)) return route.fallback();
        unexpected.add(new URL(route.request().url()).origin);
        return route.abort();
      });
      const resetCalls: string[] = [];
      reset.on('response', (response) => {
        const url = new URL(response.url());
        if (url.origin === emulator) resetCalls.push(url.pathname + ' ' + response.status());
      });
      const resetTab = await reset.newPage();
      await resetTab.goto(web + '/en/forgot-password');
      await resetTab.getByLabel('Email', { exact: true }).fill(email);
      await resetTab.locator('button[type=submit]').click();
      await resetTab.getByRole('status').waitFor();
      const resetCode = await codeFor(email, 'PASSWORD_RESET');
      try {
        await resetTab.goto(
          web + '/en/auth/action?mode=resetPassword&oobCode=' + encodeURIComponent(resetCode),
        );
      } catch {
        throw new Error('Could not open the password reset action');
      }
      const password = resetTab.locator('input[autocomplete=new-password]');
      await password.fill('FixtureNew123!pass');
      await password.press('Enter');
      try {
        await resetTab
          .getByText('Password updated. Sign in with your new password.', { exact: true })
          .waitFor({ timeout: 12_000 });
      } catch {
        const alerts = await resetTab.getByRole('alert').allTextContents();
        throw new Error(
          name +
            ' password reset did not finish: ' +
            alerts.join('; ') +
            ' / ' +
            resetCalls.join(', '),
        );
      }
      assert.equal(await resetTab.evaluate(() => document.cookie.includes('fk_auth=')), false);
      assert.deepEqual([...unexpected], []);
      console.log(
        name +
          ': new-tab verification, returning sign-in without Terms, persisted onboarding name, password reset and request boundary passed.',
      );
    } finally {
      await browser.close();
    }
  }
}

void smoke().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
