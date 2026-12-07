import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { DEFAULT_PREFERENCES } from '@fokuslah/schemas';
import type { Locale } from '@fokuslah/shared';
import { seedWebPasswordOwner } from './password-owner';

/** No route mocks: signed WEB and EXTENSION sessions, production SDK requests, real Nest + Postgres. */
export async function blockingOwner(page: Page, locale: Locale) {
  const email = `blocking-${randomUUID()}@example.test`,
    password = 'focus1234';
  const web = { 'X-Client-Type': 'WEB' },
    extension = { 'X-Client-Type': 'EXTENSION' };
  const path = (resource: string) => '/api/v1' + resource;
  const { accessToken } = await seedWebPasswordOwner(page.request, {
    email,
    password,
    displayName: 'Blocking QA',
    locale,
  });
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
