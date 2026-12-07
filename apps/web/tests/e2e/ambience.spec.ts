import { signInFixtureOwner } from './fixtures/password-owner';
import { expect, test, type Page } from '@playwright/test';
import Redis from 'ioredis';
import { createDb, mediaAssetSeeds, mediaAssets } from '@fokuslah/db';

async function seedAndSignIn(page: Page): Promise<string> {
  const email = `m6-03-web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
  await signInFixtureOwner(page, email, 'M6-03 Web');
  return email;
}

test.beforeAll(async () => {
  const target = process.env.REDIS_URL_TEST;
  if (target) {
    const redis = new Redis(target, { lazyConnect: true, maxRetriesPerRequest: 1 });
    try {
      await redis.connect();
      await redis.flushdb();
    } finally {
      redis.disconnect();
    }
  }
  const database = process.env.PLAYWRIGHT_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!database) return;
  const connection = createDb(database);
  try {
    await connection.db
      .insert(mediaAssets)
      .values(mediaAssetSeeds)
      .onConflictDoNothing({ target: mediaAssets.id });
  } finally {
    await connection.close();
  }
});

test('ambience: music keeps playing across dashboard and session navigation', async ({ page }) => {
  await seedAndSignIn(page);
  await page.goto('/en/settings/ambience');
  await expect(page.getByRole('button', { name: 'Guitar inspiration', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Guitar inspiration', exact: true }).click();
  await page.getByRole('button', { name: 'Play Guitar inspiration' }).click();
  const audio = page.getByTestId('ambience-audio');
  await expect
    .poll(async () => audio.evaluate((element: HTMLAudioElement) => !element.paused))
    .toBe(true);
  await expect
    .poll(async () => audio.evaluate((element: HTMLAudioElement) => element.duration))
    .toBeGreaterThan(1);
  await page.getByRole('button', { name: 'Change loop mode' }).click();
  await audio.evaluate((element: HTMLAudioElement) => {
    element.currentTime = element.duration - 0.2;
  });
  await expect
    .poll(
      async () =>
        audio.evaluate((element: HTMLAudioElement) => !element.paused && element.currentTime < 1),
      { timeout: 10_000 },
    )
    .toBe(true);

  await page.getByRole('link', { name: 'Dashboard' }).first().click();
  await expect(page).toHaveURL(/\/en\/dashboard$/);
  await expect
    .poll(async () => audio.evaluate((element: HTMLAudioElement) => !element.paused))
    .toBe(true);

  await page.getByRole('link', { name: 'Focus' }).first().click();
  await expect(page.getByRole('heading', { name: 'Start a focus session' })).toBeVisible();
  await page.getByRole('button', { name: 'Start session' }).click();
  await expect(page).toHaveURL(/\/en\/focus\/session\/[0-9a-f-]+$/);
  await expect
    .poll(async () => audio.evaluate((element: HTMLAudioElement) => !element.paused))
    .toBe(true);
});

test('ambience: a YouTube background stores the video id and rejects lookalikes', async ({
  page,
}) => {
  await seedAndSignIn(page);
  await page.goto('/en/settings/ambience');
  await expect(page.getByRole('button', { name: 'Guitar inspiration', exact: true })).toBeVisible();
  const input = page.getByLabel('YouTube link');
  await input.fill('https://youtu.be/dQw4w9WgXcQ?t=10');
  const [preferencesResponse] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().includes('/users/me/preferences') && response.request().method() === 'PATCH',
    ),
    page.getByRole('button', { name: 'Apply' }).click(),
  ]);
  expect(preferencesResponse.status()).toBe(200);
  await expect(page.getByText('Saved video: dQw4w9WgXcQ')).toBeVisible();

  await input.fill('https://evil.com/youtube.com/x');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText('Use a supported YouTube link.')).toBeVisible();
  await expect(page.getByText('Saved video: dQw4w9WgXcQ')).toBeVisible();
});
