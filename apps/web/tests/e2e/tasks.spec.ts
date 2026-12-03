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
  const email = `m2-02-web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
  await page.goto('/en/register');
  await page.getByLabel(/Email/i).fill(email);
  await page.getByLabel(/display name/i).fill('M2-02 Web');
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
  // The suite shares one disposable Redis; clear register limits between specs.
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

test('tasks: quick-add, complete and reorder persist after reload', async ({ page }) => {
  await registerAndVerify(page);
  await page.goto('/en/tasks');
  await expect(page.getByRole('heading', { name: 'Tasks' })).toBeVisible();

  // FR-TLS-01: the right-column add form creates tasks with optional fields.
  const quickAdd = page.getByLabel('Title', { exact: true });
  await quickAdd.fill('Alpha task');
  await page.getByRole('button', { name: 'Add task' }).click();
  await expect(page.getByText('Alpha task')).toBeVisible();

  await quickAdd.fill('Beta task');
  await page.getByRole('button', { name: 'Add task' }).click();
  await expect(page.getByText('Beta task')).toBeVisible();
  for (const title of ['100% literal', '100x wildcard']) {
    await quickAdd.fill(title);
    await page.getByRole('button', { name: 'Add task' }).click();
    await expect(page.getByText(title)).toBeVisible();
  }

  // FR-TLS-03: search treats % literally.
  await page.getByLabel('Search tasks').fill('100%');
  await expect(page.getByText('100% literal')).toBeVisible();
  await expect(page.getByText('100x wildcard')).toBeHidden();
  await page.getByLabel('Search tasks').fill('');

  // FR-TLS-04: the detail panel shows the task and its linked data.
  await page.getByRole('button', { name: 'Open task details for Beta task' }).click();
  await expect(page.getByRole('heading', { name: 'Task details' })).toBeVisible();
  await expect(page.getByText('Productive time')).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();

  // Drag Beta above Alpha and confirm the order survives a reload.
  const betaRow = page.locator('ul li', { hasText: 'Beta task' });
  const alphaRow = page.locator('ul li', { hasText: 'Alpha task' });
  await betaRow.dragTo(alphaRow);
  await page.reload();
  const titles = page.locator('ul li button.flex-1');
  await expect(titles.first()).toHaveText('Beta task');

  await page.getByLabel('Mark Beta task complete').click();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('Beta task')).toBeVisible();
  await expect(page.getByText('Alpha task')).toBeHidden();
});
