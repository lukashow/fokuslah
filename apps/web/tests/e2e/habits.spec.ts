import AxeBuilder from '@axe-core/playwright';
import Redis from 'ioredis';
import { expect, test, type Page } from '@playwright/test';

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
  const email = `m6-01-web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
  await page.goto('/en/register');
  await page.getByLabel(/Email/i).fill(email);
  await page.getByLabel(/display name/i).fill('M6-01 Web');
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

async function archiveSeededWaterHabit(page: Page) {
  await page.goto('/en/habits');
  const card = page.locator('[data-testid^="habit-"]').filter({ hasText: 'Drink water' }).first();
  await card.getByRole('button', { name: 'Archive' }).click();
  await expect(page.getByRole('heading', { name: 'Drink water' })).toHaveCount(0);
}

test.beforeAll(async () => {
  // The suite shares one disposable Redis; clear register limits before these journeys.
  const target = process.env.REDIS_URL_TEST;
  if (!target) return;
  const redis = new Redis(target, { lazyConnect: true, maxRetriesPerRequest: 1 });
  try {
    await redis.connect();
    await redis.flushdb();
  } finally {
    redis.disconnect();
  }
});

test('habits: create, check in, render the streak wall and persist', async ({ page }) => {
  await registerAndVerify(page);
  await archiveSeededWaterHabit(page);
  await page.goto('/en/habits');
  await expect(page.getByRole('heading', { name: 'Habits' })).toBeVisible();

  await page.getByRole('button', { name: 'New habit' }).click();
  await page.getByLabel('Name').fill('Read');
  // Pick a non-default icon from the visual grid picker.
  await page.getByRole('button', { name: 'Icon' }).click();
  await page.getByRole('gridcell', { name: 'Flame' }).click();
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('heading', { name: 'Read' })).toBeVisible();
  await expect(page.locator('[data-testid^="habit-"]').filter({ hasText: 'Read' }).first()).toContainText(
    'Flame',
  );

  await page.getByTestId(/habit-checkin-/).click();
  await expect(page.getByText('1 / 1 today')).toBeVisible();

  // Editing pre-selects the stored icon and the grid can change it.
  const readCard = page.locator('[data-testid^="habit-"]').filter({ hasText: 'Read' }).first();
  await readCard.getByRole('button', { name: 'Edit' }).click();
  const editTrigger = page.getByRole('button', { name: 'Icon' });
  await expect(editTrigger).toContainText('Flame');
  await editTrigger.click();
  await page.getByRole('gridcell', { name: 'Music' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(
    page.locator('[data-testid^="habit-"]').filter({ hasText: 'Read' }).first(),
  ).toContainText('Music');

  await page.getByRole('button', { name: 'Streak wall' }).click();
  const heatmap = page.locator('[data-testid^="habit-heatmap-"]');
  await expect(heatmap).toBeVisible();
  expect(await heatmap.locator('span[title]').count()).toBeGreaterThanOrEqual(330);

  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(
    accessibility.violations.filter(
      (violation) => violation.impact === 'serious' || violation.impact === 'critical',
    ),
  ).toEqual([]);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Read' })).toBeVisible();
  await expect(page.getByText('1 / 1 today')).toBeVisible();
});

test('habits: repeated taps increment a target-three habit before removing', async ({ page }) => {
  await registerAndVerify(page);
  await archiveSeededWaterHabit(page);
  await page.goto('/en/habits');
  await page.getByRole('button', { name: 'New habit' }).click();
  await page.getByLabel('Name').fill('Read x3');
  await page.getByLabel('Check-ins per day').fill('3');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('heading', { name: 'Read x3' })).toBeVisible();

  const card = page.locator('[data-testid^="habit-"]').filter({ hasText: 'Read x3' }).first();
  await card.getByRole('button', { name: 'Check in' }).click();
  await expect(card.getByText('1 / 3 today')).toBeVisible();
  await card.getByRole('button', { name: 'Check in' }).click();
  await expect(card.getByText('2 / 3 today')).toBeVisible();
  await card.getByRole('button', { name: 'Check in' }).click();
  await expect(card.getByText('3 / 3 today')).toBeVisible();
  await card.getByRole('button', { name: 'Checked in' }).click();
  await expect(card.getByText('2 / 3 today')).toBeVisible();
});

test('habits: only due habits appear in the active session and can be checked off', async ({
  page,
}) => {
  await registerAndVerify(page);
  await archiveSeededWaterHabit(page);
  await page.goto('/en/habits');
  const hiddenTime = await page.evaluate(() => {
    const date = new Date();
    const hour = String((date.getHours() + 6) % 24).padStart(2, '0');
    return `${hour}:00`;
  });

  await page.getByRole('button', { name: 'New habit' }).click();
  await page.getByLabel('Name').fill('Workout');
  await page.getByLabel('Reminder 1').fill(hiddenTime);
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('heading', { name: 'Workout' })).toBeVisible();

  await page.getByRole('button', { name: 'New habit' }).click();
  await page.getByLabel('Name').fill('Water');
  await page.getByRole('button', { name: 'Interval' }).click();
  await page.getByLabel('Every (minutes)').fill('15');
  await page.getByLabel('From', { exact: true }).fill('00:00');
  await page.getByLabel('To', { exact: true }).fill('23:59');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('heading', { name: 'Water' })).toBeVisible();

  await page.goto('/en/focus');
  await expect(page.getByRole('heading', { name: 'Start a focus session' })).toBeVisible();
  await page.getByRole('button', { name: 'Start session' }).click();
  await expect(page).toHaveURL(/\/en\/focus\/session\/[0-9a-f-]+$/);
  const sessionUrl = page.url();
  // Due habits now live behind the habits HUD widget (sixth drawer).
  await page
    .getByRole('button', { name: 'Due habits' })
    .click();
  await expect(page.getByTestId('session-habits')).toContainText('Water');
  await expect(page.getByTestId('session-habits')).not.toContainText('Workout');

  const [checkIn] = await Promise.all([
    page.waitForResponse(
      (response) => response.url().includes('/check-ins') && response.request().method() === 'POST',
    ),
    page.getByRole('button', { name: 'Check in Water' }).click(),
  ]);
  expect(checkIn.status()).toBe(201);
  await expect(page).toHaveURL(sessionUrl);
  await expect(page.getByTestId('session-habits')).toHaveCount(0);
});

test('habits: exactly one tab shows a due reminder', async ({ page, context }) => {
  await registerAndVerify(page);
  await archiveSeededWaterHabit(page);
  await page.goto('/en/habits');
  await page.getByRole('button', { name: 'New habit' }).click();
  await page.getByLabel('Name').fill('Water');
  await page.getByRole('button', { name: 'Interval' }).click();
  await page.getByLabel('Every (minutes)').fill('15');
  await page.getByLabel('From', { exact: true }).fill('00:00');
  await page.getByLabel('To', { exact: true }).fill('23:59');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('heading', { name: 'Water' })).toBeVisible();

  await page.clock.install({ time: new Date('2026-12-02T09:00:30.000Z') });
  await page.reload();
  await expect(page.getByTestId('habit-reminder')).toBeVisible({ timeout: 15_000 });

  const second = await context.newPage();
  await second.clock.install({ time: new Date('2026-12-02T09:00:30.000Z') });
  await second.goto('/en/habits');
  await expect(second.getByRole('heading', { name: 'Water' })).toBeVisible();
  await second.waitForTimeout(2_000);
  await expect(second.getByTestId('habit-reminder')).toHaveCount(0);

  await page.getByTestId('habit-reminder').getByRole('button', { name: 'Check in' }).click();
  await expect(page.getByText('1 / 1 today')).toBeVisible();
});
