import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { seedBrowserPasswordAccount } from '../../../../api/tests/fixtures/browser-password-account';

export const fixturePassword = 'focus1234';

export async function seedWebPasswordOwner(
  request: APIRequestContext,
  input: Parameters<typeof seedBrowserPasswordAccount>[1],
) {
  const userId = await seedBrowserPasswordAccount(process.env.PLAYWRIGHT_DATABASE_URL, input);
  const response = await request.post('/api/v1/auth/login', {
    data: { email: input.email, password: input.password },
  });
  expect(response.status()).toBe(200);
  const body = (await response.json()) as { accessToken: string; user: { id: string } };
  expect(body.user.id).toBe(userId);
  return body;
}

export async function signInFixtureOwner(page: Page, email: string, displayName: string) {
  const body = await seedWebPasswordOwner(page.request, {
    email,
    displayName,
    password: fixturePassword,
  });
  await page.goto('/en/onboarding');
  await expect(page).toHaveURL(/\/en\/onboarding/, { timeout: 15_000 });
  return body;
}
