import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { DEFAULT_PREFERENCES } from '@fokuslah/schemas';
import { TERMS_VERSION, type Locale } from '@fokuslah/shared';

/** Only synthetic owners and the disposable local mail catcher used by the web suite. */
async function verificationToken(email: string) {
  const mail = new URL(
    process.env.PLAYWRIGHT_MAILPIT_URL ?? process.env.MAILPIT_URL_TEST ?? 'http://127.0.0.1:8025',
  );
  if (mail.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(mail.hostname))
    throw new Error('Use the loopback test Mailpit instance.');
  let token: string | undefined;
  await expect
    .poll(
      async () => {
        const inbox = await fetch(new URL('/api/v1/messages?limit=50', mail));
        if (!inbox.ok) throw new Error('Local mail catcher unavailable.');
        const { messages } = (await inbox.json()) as {
          messages: { ID: string; To: { Address: string }[] }[];
        };
        const id = messages.find((message) => message.To.some((to) => to.Address === email))?.ID;
        if (!id) return false;
        const body = await fetch(new URL('/api/v1/message/' + encodeURIComponent(id), mail));
        if (!body.ok) return false;
        const { Text } = (await body.json()) as { Text: string };
        token = Text.replace(/=\r?\n/g, '')
          .replace(/=3D/gi, '=')
          .match(/verify-email\?token=([\w-]+)/)?.[1];
        return Boolean(token); // Never print a credential in a locator/poll failure.
      },
      {
        timeout: 30_000,
        message: 'The local catcher received this synthetic owner’s verification email',
      },
    )
    .toBe(true);
  if (!token) throw new Error('Verification message missing.');
  return token;
}

/** No route mocks: signed WEB and EXTENSION sessions, production SDK requests, real Nest + Postgres. */
export async function blockingOwner(page: Page, locale: Locale) {
  const email = `blocking-${randomUUID()}@example.test`,
    password = 'focus1234';
  const web = { 'X-Client-Type': 'WEB' },
    extension = { 'X-Client-Type': 'EXTENSION' };
  const path = (resource: string) => '/api/v1' + resource;
  expect(
    (
      await page.request.post(path('/auth/register'), {
        headers: web,
        data: {
          email,
          password,
          displayName: 'Blocking QA',
          locale,
          timezone: 'Asia/Kuala_Lumpur',
          acceptTerms: true,
          termsVersion: TERMS_VERSION,
        },
      })
    ).status(),
  ).toBe(201);
  const verified = await page.request.post(path('/auth/verify-email'), {
    headers: web,
    data: { token: await verificationToken(email) },
  });
  expect(verified.status()).toBe(200);
  const { accessToken } = (await verified.json()) as { accessToken: string };
  const headers = { ...web, Authorization: 'Bearer ' + accessToken };
  const setDaily = async (daily: number | null) => {
    expect(
      (
        await page.request.put(path('/users/me/goals'), {
          headers,
          data: { daily, weekly: null, monthly: null },
        })
      ).status(),
    ).toBe(200);
  };
  await setDaily(null);
  return {
    setDaily,
    async setScreenHeartbeat(seconds: number) {
      const result = await page.request.patch(path('/users/me/preferences'), {
        headers,
        data: {
          monitoringDefaults: {
            ...DEFAULT_PREFERENCES.monitoringDefaults,
            screenHeartbeatSeconds: seconds,
          },
        },
      });
      expect(result.ok()).toBe(true);
    },
    async registerBrowser() {
      const login = await page.request.post(path('/auth/login'), {
        headers: extension,
        data: { email, password },
      });
      expect(login.status()).toBe(200);
      const auth = (await login.json()) as { accessToken: string };
      const name = 'QA Firefox';
      const result = await page.request.post(path('/devices'), {
        headers: { ...extension, Authorization: 'Bearer ' + auth.accessToken },
        data: {
          installationId: randomUUID(),
          platform: 'FIREFOX',
          type: 'BROWSER_EXTENSION',
          name,
          appVersion: '1.0.0',
        },
      });
      expect(result.ok()).toBe(true);
      return name;
    },
    async start() {
      const result = await page.request.post(path('/focus-sessions'), {
        headers,
        data: {
          name: 'Timer only',
          category: 'STUDY',
          timerConfig: DEFAULT_PREFERENCES.focusDefaults,
          monitoringConfig: { ...DEFAULT_PREFERENCES.monitoringDefaults, components: [] },
        },
      });
      expect(result.status()).toBe(201);
      return ((await result.json()) as { id: string }).id;
    },
    async pause(id: string) {
      expect(
        (
          await page.request.post(path('/focus-sessions/' + id + '/pause'), { headers, data: {} })
        ).status(),
      ).toBe(200);
    },
    async get(resource: string) {
      const result = await page.request.get(path(resource), { headers });
      expect(result.status()).toBe(200);
      return result.json() as Promise<unknown>;
    },
  };
}
