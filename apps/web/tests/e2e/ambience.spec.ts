import { expect, test, type Page } from '@playwright/test';
import Redis from 'ioredis';
import { createDb, mediaAssetSeeds, mediaAssets } from '@fokuslah/db';

const mailpit = process.env.PLAYWRIGHT_MAILPIT_URL ?? 'http://127.0.0.1:1';
const password = 'focus1234';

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
      const full = (await detail.json()) as { Text: string };
      const body = (full.Text ?? '').replace(/=\n/g, '').replace(/=3D/g, '=');
      const link = body.match(/https?:\/\/[^\s"'<>]+token=[^\s"'<>]+/);
      if (link) return link[0];
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`No verification mail for ${email} within 30 s.`);
}

async function registerAndVerify(page: Page): Promise<string> {
  const email = `m6-03-web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
  await page.goto('/en/register');
  await page.getByLabel(/Email/i).fill(email);
  await page.getByLabel(/display name/i).fill('M6-03 Web');
  await page.getByLabel(/^Password \(8\+ characters, a letter and a digit\)$/i).fill(password);
  await page.getByLabel(/confirm password/i).fill(password);
  await page.getByLabel(/terms/i).check();
  await page.getByRole('button', { name: /create account/i }).click();
  await expect(page.getByRole('heading', { name: /check your inbox/i })).toBeVisible();
  const link = await waitForVerificationLink(email);
  const token = new URL(link).searchParams.get('token');
  await page.goto(`/en/verify-email?token=${token}`);
  await expect(page).toHaveURL(/\/en\/onboarding/, { timeout: 15_000 });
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
  await registerAndVerify(page);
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
  await registerAndVerify(page);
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
