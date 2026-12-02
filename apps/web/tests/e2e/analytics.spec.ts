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

async function registerAndVerify(page: Page): Promise<void> {
  const email = `m2-05-web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
  await page.goto('/en/register');
  await page.getByLabel(/Email/i).fill(email);
  await page.getByLabel(/display name/i).fill('M2-05 Web');
  await page.getByLabel(/^Password \(8\+ characters, a letter and a digit\)$/i).fill(password);
  await page.getByLabel(/confirm password/i).fill(password);
  await page.getByLabel(/terms/i).check();
  await page.getByRole('button', { name: /create account/i }).click();
  await expect(page.getByRole('heading', { name: /check your inbox/i })).toBeVisible();
  const link = await waitForVerificationLink(email);
  const token = new URL(link).searchParams.get('token');
  await page.goto(`/en/verify-email?token=${token}`);
  await expect(page).toHaveURL(/\/en\/onboarding/, { timeout: 15_000 });
  await page.goto('/en/tasks');
  await expect(page.getByRole('heading', { name: 'Tasks' })).toBeVisible();
}

async function addTask(page: Page, title: string): Promise<void> {
  const quickAdd = page.getByLabel('New task');
  await quickAdd.fill(title);
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByText(title)).toBeVisible();
}

test('M2-05: dashboard and analytics render after a completed short session', async ({ page }) => {
  await registerAndVerify(page);
  const taskTitle = `Analytics task ${Date.now()}`;
  await addTask(page, taskTitle);

  await page.goto('/en/focus');
  await expect(page.getByRole('heading', { name: 'Start a focus session' })).toBeVisible();
  await page.getByLabel(taskTitle).check();
  const sessionName = await page.getByLabel('Session name').inputValue();

  const [startResponse] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().includes('/focus-sessions') && response.request().method() === 'POST',
    ),
    page.getByRole('button', { name: 'Start session' }).click(),
  ]);
  expect(startResponse.status()).toBe(201);
  await expect(page).toHaveURL(/\/en\/focus\/session\/[0-9a-f-]+$/);
  const sessionId = page.url().split('/').at(-1) ?? '';

  // Let the server-side timer record at least one second of focus time.
  const remaining = page.getByTestId('session-remaining');
  const firstReading = await remaining.textContent();
  await expect.poll(async () => remaining.textContent(), { timeout: 6_000 }).not.toBe(firstReading);

  await page.getByTestId('session-stop').click();
  await expect(page.getByRole('dialog', { name: 'Stop this session?' })).toBeVisible();
  await page.getByTestId('session-stop-confirm').click();
  await expect(page).toHaveURL(new RegExp(`/en/focus/session/${sessionId}/summary$`));

  await page.goto('/en/dashboard');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Goal progress' })).toBeVisible();
  await expect(page.getByText('Daily goal')).toBeVisible();
  await expect(page.getByText('Weekly goal')).toBeVisible();
  await expect(page.getByText('Monthly goal')).toBeVisible();
  await expect(page.getByRole('link', { name: /Open analytics/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Today’s sessions' })).toBeVisible();
  await expect(page.getByText(sessionName).first()).toBeVisible();

  await page.getByRole('link', { name: /Open analytics/ }).click();
  await expect(page).toHaveURL(/\/en\/analytics$/);
  await expect(page.getByRole('heading', { name: 'Analytics' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Day' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Week' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Month' })).toBeVisible();
});
