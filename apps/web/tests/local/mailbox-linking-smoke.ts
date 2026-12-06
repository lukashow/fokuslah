import assert from 'node:assert/strict';
import { randomInt, randomUUID } from 'node:crypto';
import { chromium, firefox, expect as baseExpect, type Browser, type Page } from '@playwright/test';
import { TERMS_VERSION } from '@fokuslah/shared';
import { z } from 'zod';

const origin = 'http://localhost:3000';
const auth = 'http://127.0.0.1:9099';
const inbox = 'http://127.0.0.1:28025';
const password = 'MailboxFixture-234!';
const headers = { Origin: origin, 'X-Client-Type': 'WEB' };
const expect = baseExpect.configure({ timeout: 30_000 });
const identity = z.object({ user: z.object({ id: z.uuid() }) });
type Method = 'google.com' | 'github.com' | 'password';
const labels = { 'google.com': 'Google', 'github.com': 'GitHub', password: 'Email and password' };

async function token(method: Method, email: string, subjects: Record<string, string>) {
  const operation = method === 'password' ? 'signInWithPassword' : 'signInWithIdp';
  const data =
    method === 'password'
      ? { email, password, returnSecureToken: true }
      : {
          requestUri: origin,
          returnSecureToken: true,
          postBody: new URLSearchParams({
            providerId: method,
            id_token: JSON.stringify({ sub: subjects[method], email, email_verified: true }),
          }).toString(),
        };
  const result = await fetch(
    `${auth}/identitytoolkit.googleapis.com/v1/accounts:${operation}?key=demo-api-key`,
    {
      method: 'POST',
      redirect: 'error',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(data),
    },
  );
  assert.equal(result.status, 200, 'demo token exchange');
  return z.object({ idToken: z.string() }).parse(await result.json()).idToken;
}

async function deliver(email: string, seen: Set<string>) {
  let messageId: string | undefined;
  await expect
    .poll(async () => {
      const response = await fetch(inbox + '/api/v1/messages');
      if (!response.ok) return false;
      const list = z
        .object({
          messages: z.array(
            z.object({
              ID: z.string(),
              Subject: z.string(),
              To: z.array(z.object({ Address: z.string() })),
            }),
          ),
        })
        .parse(await response.json());
      messageId = list.messages.find(
        (m) =>
          !seen.has(m.ID) &&
          m.Subject === 'Confirm a new sign-in method' &&
          m.To.some((recipient) => recipient.Address === email),
      )?.ID;
      return Boolean(messageId);
    })
    .toBe(true);
  if (!messageId) throw new Error('No confirmation mail');
  seen.add(messageId);
  const message = await fetch(inbox + '/api/v1/message/' + encodeURIComponent(messageId));
  const text = z.object({ Text: z.string() }).parse(await message.json()).Text;
  const raw = /http:\/\/localhost:3000\/en\/auth\/action\?mode=mailboxLink#[^\s]+/.exec(text)?.[0];
  if (!raw) throw new Error('No local confirmation URL');
  return raw;
}

async function settings(page: Page, methods: Method[]) {
  await page.goto(origin + '/en/settings/account', { timeout: 90_000 });
  const section = page.getByRole('region', { name: 'Sign-in methods' });
  for (const method of methods) {
    await expect(
      section
        .getByRole('listitem')
        .filter({ hasText: labels[method] })
        .getByText('Connected', { exact: true }),
    ).toBeVisible();
  }
}

let phase = 'startup';
async function hydrate(page: Page) {
  const theme = page.getByRole('button', { name: /Toggle (dark|light) mode/ });
  const dark = () => page.locator('html').evaluate((html) => html.classList.contains('dark'));
  await expect
    .poll(async () => {
      const before = await dark();
      await theme.click();
      try {
        await expect.poll(dark, { timeout: 1000 }).toBe(!before);
        return true;
      } catch {
        return false;
      }
    })
    .toBe(true);
}

async function verify(
  browser: Browser,
  entry: 'login' | 'register',
  original: 'google.com' | 'github.com',
) {
  const email = `cr0040-${randomUUID()}@example.test`;
  const subjects = {
    'google.com': String(randomInt(1e10, 1e11)),
    'github.com': String(randomInt(1e10, 1e11)),
  };
  const socialTarget = original === 'google.com' ? 'github.com' : 'google.com';
  const methods = [socialTarget, 'password'] as const;
  const seen = new Set<string>();
  const ownerContext = await browser.newContext({ serviceWorkers: 'block' });
  const flow = await browser.newContext({ serviceWorkers: 'block' });
  try {
    phase = entry + ': seed original ' + original;
    const signup = await ownerContext.request.post(origin + '/api/v1/auth/firebase', {
      headers,
      data: {
        intent: 'SIGNUP',
        idToken: await token(original, email, subjects),
        displayName: 'Mailbox Fixture',
        acceptTerms: true,
        termsVersion: TERMS_VERSION,
        locale: 'en',
        timezone: 'Asia/Kuala_Lumpur',
      },
    });
    assert.equal(signup.status(), 200);
    const { user } = identity.parse(await signup.json());
    const owner = await ownerContext.newPage();
    await settings(owner, [original]);
    await flow.route(
      /^https:\/\/(accounts\.google\.com\/o\/oauth2\/v2\/auth|github\.com\/login\/oauth\/authorize)\?/,
      async (route) => {
        const url = new URL(route.request().url());
        const method = url.hostname === 'github.com' ? 'github.com' : 'google.com';
        const callback = new URL(url.searchParams.get('redirect_uri') ?? '');
        if (callback.origin !== origin) return route.abort();
        callback.searchParams.set('state', url.searchParams.get('state') ?? '');
        callback.searchParams.set(
          'code',
          Buffer.from(
            JSON.stringify({
              email,
              subject: subjects[method],
              nonce: url.searchParams.get('nonce'),
            }),
          ).toString('base64url'),
        );
        await route.fulfill({ status: 302, headers: { location: callback.href } });
      },
    );
    const page = await flow.newPage();
    for (const method of methods) {
      phase = entry + ': request ' + method;
      await page.goto(`${origin}/en/${entry}`, { timeout: 90_000 });
      await hydrate(page);
      if (method === 'password') {
        const form = page.locator('form').filter({ has: page.locator('input[type="password"]') });
        await form.getByLabel('Email', { exact: true }).fill(email);
        await form.getByLabel('Password', { exact: true }).fill(password);
        await form
          .getByRole('button', {
            name: entry === 'login' ? 'Sign in' : 'Create account',
            exact: true,
          })
          .click();
      } else {
        // Unit tests cover the ordinary button's collision handoff. Start that
        // handoff here so the browser smoke can simulate the second provider.
        const start = await flow.request.post(origin + '/api/v1/auth/firebase/mailbox/start', {
          headers,
          data: { method },
        });
        assert.equal(start.status(), 200);
        const { authorizeUrl } = z.object({ authorizeUrl: z.url() }).parse(await start.json());
        await page.goto(authorizeUrl);
      }
      await expect(page.getByText('If your account is eligible', { exact: false })).toBeVisible();
      phase = entry + ': confirm ' + method;
      const confirmation = await deliver(email, seen);
      await page.goto(confirmation);
      const methodRow = owner
        .getByRole('region', { name: 'Sign-in methods' })
        .getByRole('listitem')
        .filter({ hasText: labels[method] });
      await owner.reload();
      await expect(methodRow.getByText('Not connected', { exact: true })).toBeVisible();
      const resumed = page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === '/api/v1/auth/firebase/mailbox/resume' &&
          response.request().method() === 'POST',
      );
      if (method === 'password') {
        await page.getByLabel('New password', { exact: true }).fill(password);
        await page.getByRole('button', { name: 'Set password', exact: true }).click();
      } else {
        await page.getByRole('button', { name: 'Connect ' + labels[method], exact: true }).click();
      }
      const session = await resumed;
      assert.equal(session.status(), 200, 'automatic sign-in after confirmation');
      assert.equal(identity.parse(await session.json()).user.id, user.id);
      await page.waitForURL(/\/en\/(?:onboarding|dashboard)$/);
      await settings(page, method === 'password' ? [...methods, original] : [original, method]);
      const rawCode = new URLSearchParams(new URL(confirmation).hash.slice(1)).get('confirmation');
      const replay = await flow.request.post(
        origin +
          '/api/v1/auth/firebase/mailbox/complete-' +
          (method === 'password' ? 'password' : 'social'),
        {
          headers,
          data: { method, confirmation: rawCode, ...(method === 'password' ? { password } : {}) },
        },
      );
      assert.equal(replay.status(), 410, 'the mailbox link is single use');
      await flow.clearCookies();
      if (method === 'password') {
        phase = entry + ': browser sign-in with the new password';
        await page.goto(`${origin}/en/${entry}`);
        await hydrate(page);
        const credentials = page
          .locator('form')
          .filter({ has: page.locator('input[type="password"]') });
        await credentials.getByLabel('Email', { exact: true }).fill(email);
        await credentials.getByLabel('Password', { exact: true }).fill(password);
        const signedIn = page.waitForResponse(
          (response) =>
            new URL(response.url()).pathname === '/api/v1/auth/firebase' &&
            response.request().method() === 'POST',
        );
        await credentials
          .getByRole('button', {
            name: entry === 'login' ? 'Sign in' : 'Create account',
            exact: true,
          })
          .click();
        const result = await signedIn;
        assert.equal(result.status(), 200);
        assert.equal(identity.parse(await result.json()).user.id, user.id);
        await page.waitForURL(/\/en\/(?:onboarding|dashboard)$/);
        await settings(page, [...methods, original]);
      } else {
        await settings(owner, [original, method]);
        await new Promise((resolve) => setTimeout(resolve, 61_000));
      }
    }
    phase = entry + ': verify all three resolve to original user';
    for (const method of [...methods, original]) {
      const result = await flow.request.post(origin + '/api/v1/auth/firebase', {
        headers,
        data: { intent: 'LOGIN', idToken: await token(method, email, subjects) },
      });
      assert.equal(result.status(), 200);
      assert.equal(identity.parse(await result.json()).user.id, user.id);
    }
    console.log(
      `/${entry}: added ${methods.join(' + ')}; all three Connected and same app user ID.`,
    );
  } finally {
    await flow.close();
    await ownerContext.close();
  }
}

async function main() {
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099');
  assert.equal(process.env.FIREBASE_AUTH_PROJECT_ID, 'demo-fokuslah');
  assert.equal(process.env.WEB_APP_URL, origin);
  const requested = process.argv[2];
  assert.ok(requested === 'chromium' || requested === 'firefox');
  await expect
    .poll(
      async () => {
        try {
          return (
            await fetch(origin + '/api/v1/health/ready', { signal: AbortSignal.timeout(1800) })
          ).status;
        } catch {
          return 0;
        }
      },
      { timeout: 150_000 },
    )
    .toBe(200);
  const browser = await (requested === 'chromium' ? chromium : firefox).launch();
  try {
    assert.equal(browser.browserType().name(), requested);
    console.log(`CR-0040 browser: ${requested} ${browser.version()}`);
    for (const entry of ['login', 'register'] as const) {
      const results = await Promise.allSettled([
        verify(browser, entry, 'github.com'),
        verify(browser, entry, 'google.com'),
      ]);
      for (const result of results) if (result.status === 'rejected') throw result.reason;
    }
  } finally {
    await browser.close();
  }
}
void main().catch((error: unknown) => {
  // Do not include query strings, credentials, confirmation fragments, or HTML dumps in test output.
  console.error(
    `CR-0040 browser smoke failed during ${phase}: ${error instanceof Error ? error.name : 'Error'}`,
  );
  process.exitCode = 1;
});
