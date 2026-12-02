import { expect, test, type Page } from '@playwright/test';
import Redis from 'ioredis';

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
  const email = `m6-02-web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
  await page.goto('/en/register');
  await page.getByLabel(/Email/i).fill(email);
  await page.getByLabel(/display name/i).fill('M6-02 Web');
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
  if (!target) return;
  const redis = new Redis(target, { lazyConnect: true, maxRetriesPerRequest: 1 });
  try {
    await redis.connect();
    await redis.flushdb();
  } finally {
    redis.disconnect();
  }
});

test('hydration: the dashboard checks in the water habit and restores totals', async ({
  page,
}) => {
  await registerAndVerify(page);
  await page.goto('/en/dashboard');
  const card = page.getByTestId('dashboard-hydration');
  const habits = page.getByTestId('dashboard-today-habits');
  await expect(card).toContainText('0 ml today');

  const add = card.getByRole('button', { name: 'I drank water' });
  for (let glass = 1; glass <= 10; glass += 1) {
    await add.click();
    await expect(card).toContainText(`${glass * 250} ml today`);
  }
  await expect(habits).toContainText('10/10');

  await habits.getByRole('button', { name: 'Undo check-in for Drink water' }).click();
  await expect(card).toContainText('2250 ml today');
  await expect(habits).toContainText('9/10');
});
