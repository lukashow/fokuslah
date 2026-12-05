import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  chromium,
  firefox,
  expect as playwrightExpect,
  type BrowserType,
  type Page,
} from '@playwright/test';
import { z } from 'zod';
import { web } from './auth-smoke-origin';

// Run only with the disposable local dev:auth stack and a demo project.
const emulator = 'http://127.0.0.1:9099';
const oldPassword = 'LocalStudy123!';
const newPassword = 'LocalFocus456!';
const expect = playwrightExpect.configure({ timeout: 20_000 });
const oobSchema = z.object({
  oobCodes: z.array(
    z.object({ email: z.string(), requestType: z.string(), oobCode: z.string().min(1) }),
  ),
});

async function actionLink(email: string, kind: 'VERIFY_EMAIL' | 'PASSWORD_RESET') {
  let code: string | undefined;
  await expect
    .poll(async () => {
      const response = await fetch(emulator + '/emulator/v1/projects/demo-fokuslah/oobCodes');
      const { oobCodes } = oobSchema.parse(await response.json());
      code = oobCodes.findLast(
        (item) => item.email === email && item.requestType === kind,
      )?.oobCode;
      return Boolean(code);
    })
    .toBe(true);
  if (!code) throw new Error('No local code');
  const link = new URL('/en/auth/action', web);
  link.searchParams.set('mode', kind === 'VERIFY_EMAIL' ? 'verifyEmail' : 'resetPassword');
  link.searchParams.set('oobCode', code);
  return link.href;
}

async function run(browserType: BrowserType, dark: boolean) {
  const browser = await browserType.launch();
  let phase = 'signup';
  let diagnosticPage: Page | undefined;
  const statuses: string[] = [];
  const formEvents: string[] = [];
  const diagnose = (page: Page) => {
    diagnosticPage = page;
    page.on('response', (response) => {
      const url = new URL(response.url());
      if (url.origin === emulator)
        statuses.push(`${url.pathname.split('/').at(-1)}:${response.status()}`);
    });
    return page;
  };
  try {
    const signup = await browser.newContext({ serviceWorkers: 'block' });
    const allowed = [web, emulator, 'http://127.0.0.1:4000', 'http://localhost:4000'];
    const blockExternal = async (context: typeof signup) => {
      await context.route('**/*', (route) =>
        allowed.includes(new URL(route.request().url()).origin) ? route.fallback() : route.abort(),
      );
    };
    await blockExternal(signup);
    const guest = diagnose(await signup.newPage());
    const email = `cr0031-${randomUUID()}@example.test`;
    await guest.goto(web + '/en/register');
    phase = 'initial form without Terms';
    await expect(guest.getByRole('checkbox')).toHaveCount(0);
    // Wait for an interactive auth shell before filling a cold-loaded form.
    await guest.getByRole('button', { name: 'Toggle dark mode' }).click();
    await expect
      .poll(async () => (await signup.cookies()).some((cookie) => cookie.name === 'fk_auth_theme'))
      .toBe(true);
    phase = 'email and password fields';
    await guest.getByLabel('Email', { exact: true }).fill(email);
    await guest.getByLabel('Password', { exact: true }).fill(oldPassword);
    await guest.exposeFunction('recordSmokeFormEvent', (value: string) => formEvents.push(value));
    await guest.evaluate(() => {
      const dispatch = (window as Window & { recordSmokeFormEvent?: (value: string) => void })
        .recordSmokeFormEvent;
      document.addEventListener('submit', () => dispatch?.('submit'), true);
      document.addEventListener(
        'invalid',
        (event) => {
          if (event.target instanceof HTMLInputElement) dispatch?.('invalid:' + event.target.type);
        },
        true,
      );
    });
    await guest.getByRole('button', { name: 'Create account', exact: true }).click();
    phase = 'verification waiting screen';
    await expect(guest.getByRole('heading', { name: 'Check your inbox' })).toBeVisible();
    phase = 'signup verification';
    const verification = await signup.newPage();
    await verification.goto(await actionLink(email, 'VERIFY_EMAIL'));
    await expect(guest.getByRole('heading', { name: 'Finish account setup' })).toBeVisible();
    assert.ok(!(await signup.cookies()).some((cookie) => cookie.name === 'fk_auth'));
    await expect(guest.getByRole('checkbox')).not.toBeChecked();
    await guest.getByLabel('Display name').fill('Local Study');
    const create = guest.getByRole('button', { name: 'Create account', exact: true });
    await expect(create).toBeDisabled();
    await guest.getByRole('checkbox').check();
    await create.click();
    await guest.waitForURL(/\/en\/onboarding$/, { timeout: 30_000 });
    await signup.close();

    phase = 'reset request';
    const context = await browser.newContext({
      colorScheme: dark ? 'light' : 'dark',
      serviceWorkers: 'block',
    });
    await blockExternal(context);
    const page = diagnose(await context.newPage());
    await page.goto(web + '/en/forgot-password');
    const link = page.getByRole('link', { name: 'Sign in', exact: true });
    const checkTheme = async (target: Page, expectedDark: boolean) => {
      if (expectedDark) await expect(target.locator('html')).toHaveClass(/\bdark\b/);
      else await expect(target.locator('html')).not.toHaveClass(/\bdark\b/);
    };
    await checkTheme(page, !dark);
    await expect(link).toHaveClass(/\bborder\b/);
    await page.getByRole('button', { name: 'Send password reset link' }).focus();
    await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
    await page.getByRole('button', { name: 'Toggle dark mode' }).click();
    await checkTheme(page, dark);
    const requestReset = async (address: string) => {
      await page.getByLabel('Email', { exact: true }).fill(address);
      await page.getByRole('button', { name: 'Send password reset link' }).click();
      const notice = page.getByRole('status').filter({ hasText: 'If an account exists' });
      await expect(notice).toBeVisible();
      return notice.textContent();
    };
    const unknown = await requestReset(`missing-${randomUUID()}@example.test`);
    await page.reload();
    const known = await requestReset(email);
    assert.equal(unknown, known);

    phase = 'loading and reset';
    const resetLink = await actionLink(email, 'PASSWORD_RESET');
    const resetPage = diagnose(await context.newPage());
    let release: () => void = () => undefined;
    const paused = new Promise<void>((resolve) => {
      release = resolve;
    });
    let delayValidation = true;
    await resetPage.route('**/accounts:resetPassword?*', async (route) => {
      if (delayValidation && new URL(route.request().url()).origin === emulator) await paused;
      await route.fallback();
    });
    try {
      const response = await resetPage.goto(resetLink, { waitUntil: 'domcontentloaded' });
      assert.equal(response?.status(), 200);
      assert.match(response?.headers()['cache-control'] ?? '', /no-store/);
      assert.equal(response?.headers()['referrer-policy'], 'no-referrer');
      const html = (await response?.text())?.match(/<html[^>]*>/)?.[0];
      assert.equal(Boolean(html?.includes('class="dark"')), dark);
      await expect(
        resetPage.getByRole('status').filter({ hasText: 'Checking your reset link' }),
      ).toBeVisible();
      await expect(resetPage.getByLabel('New password', { exact: true })).toHaveCount(0);
      await checkTheme(resetPage, dark);
    } finally {
      delayValidation = false;
      release();
    }
    await expect(resetPage.getByRole('heading', { name: 'Set a new password' })).toBeVisible();
    assert.equal(new URL(resetPage.url()).search, '');
    await resetPage.getByLabel('New password', { exact: true }).fill(newPassword);
    await resetPage.getByRole('button', { name: 'Save new password' }).click();
    await expect(
      resetPage.getByRole('status').filter({ hasText: /password.*(updated|reset)/i }),
    ).toBeVisible();
    assert.ok(!(await context.cookies()).some((cookie) => cookie.name === 'fk_auth'));

    phase = 'used reset link and new password sign-in';
    await resetPage.goto(resetLink);
    await expect(
      resetPage.getByRole('alert').filter({ hasText: /invalid|expired/i }),
    ).toBeVisible();
    await expect(resetPage.getByLabel('New password', { exact: true })).toHaveCount(0);
    await resetPage.getByRole('link', { name: 'Sign in', exact: true }).click();
    await resetPage.getByLabel('Email', { exact: true }).fill(email);
    await resetPage.getByLabel('Password', { exact: true }).fill(oldPassword);
    await resetPage.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(
      resetPage.getByRole('alert').filter({ hasText: 'Incorrect email or password' }),
    ).toBeVisible();
    await resetPage.getByLabel('Password', { exact: true }).fill(newPassword);
    await resetPage.getByRole('button', { name: 'Sign in', exact: true }).click();
    await resetPage.waitForURL(/\/en\/onboarding$/, { timeout: 30_000 });
    console.log(
      `${browserType.name()}: verified signup, themed reset (${dark ? 'dark' : 'light'}), single-use link and new-password sign-in passed`,
    );
  } catch {
    // Never print request URLs, action codes, credentials, request bodies, or browser traces.
    const alerts = await diagnosticPage
      ?.locator('#main-content [role=alert]')
      .allTextContents()
      .catch(() => []);
    const state = (alerts ?? []).some((message) =>
      /service|configuration|connect|network|enable/i.test(message),
    )
      ? 'configuration/network alert'
      : (alerts?.length ?? 0)
        ? 'form alert'
        : 'no form alert';
    throw new Error(
      `${browserType.name()}: ${phase} check failed (${state}; local responses ${statuses.join(', ') || 'none'}; form events ${formEvents.join(', ') || 'none'})`,
    );
  } finally {
    await browser.close();
  }
}

void (async () => {
  await run(chromium, false);
  await run(firefox, true);
})().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Local auth smoke failed');
  process.exitCode = 1;
});
