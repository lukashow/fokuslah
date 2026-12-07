import { signInFixtureOwner } from './fixtures/password-owner';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const API = `http://127.0.0.1:${process.env.PLAYWRIGHT_API_PORT ?? '4317'}/api/v1`;
const today = new Date();
const localToday = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/London',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(today);
const weekStart = (date: string) => {
  const [year, month, day] = date.split('-').map(Number);
  const at = new Date(Date.UTC(year, month - 1, day));
  const offset = (at.getUTCDay() + 6) % 7;
  return new Date(at.getTime() - offset * 86_400_000).toISOString().slice(0, 10);
};
const addDays = (date: string, days: number) =>
  new Date(new Date(`${date}T00:00:00Z`).getTime() + days * 86_400_000).toISOString().slice(0, 10);
const nextMonday = addDays(weekStart(localToday), 7);
const nextWednesday = addDays(nextMonday, 2);
const at = (date: string, time: string) => new Date(`${date}T${time}:00.000Z`).toISOString();

test.use({ viewport: { width: 1440, height: 1300 } });

async function seedAndSignIn(page: Page): Promise<string> {
  const email = `m5-04-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
  const body = await signInFixtureOwner(page, email, 'M5-04 Web');
  return body.accessToken;
}

async function seed(page: Page, token: string) {
  const call = async (path: string, method: string, data?: unknown) => {
    const response = await page.request.fetch(`${API}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}` },
      data,
    });
    if (!response.ok()) {
      throw new Error(`${method} ${path} -> ${response.status()} ${await response.text()}`);
    }
    return response.json();
  };
  await call('/users/me/preferences', 'PATCH', { timezone: 'Europe/London' });
  await call('/availability-windows', 'PUT', {
    windows: [{ weekday: 'MONDAY', startTime: '08:00', endTime: '12:00', isPreferred: true }],
  });
  await call('/fixed-blocks', 'POST', {
    title: 'Morning class',
    category: 'CLASS',
    weekdays: ['MONDAY'],
    startTime: '09:00',
    endTime: '10:00',
    color: 'sky',
  });
  await call('/calendar-events', 'POST', {
    title: 'Team call',
    startsAt: at(nextMonday, '11:00'),
    endsAt: at(nextMonday, '12:00'),
    isBusy: true,
    color: 'amber',
  });
  await call('/flexible-blocks', 'POST', {
    title: 'Gym',
    category: 'EXERCISE',
    durationMinutes: 60,
    timesPerWeek: 1,
    allowedWeekdays: ['MONDAY'],
    windowStart: '13:00',
    windowEnd: '15:00',
    color: 'violet',
  });
  const task = await call('/tasks', 'POST', { title: 'Drag me' });
  await call('/task-blocks', 'POST', {
    taskId: task.id,
    startsAt: at(nextMonday, '15:00'),
    endsAt: at(nextMonday, '16:00'),
  });
  return task as { id: string; title: string };
}

test('M5-04: week layers, drag a task to a slot, setup flow and axe', async ({ page }) => {
  test.slow();
  const token = await seedAndSignIn(page);
  const task = await seed(page, token);

  await page.goto(`/en/calendar?view=week&date=${nextMonday}`);
  await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();
  for (const kind of ['fixed', 'event', 'flexible', 'taskBlock']) {
    await expect(page.getByTestId(`calendar-block-${kind}`).first()).toBeVisible();
  }

  const warnings = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(
    warnings.violations.filter((violation) =>
      ['serious', 'critical'].includes(violation.impact ?? ''),
    ),
  ).toEqual([]);

  // Drag "Drag me" onto Wednesday 14:00. react-big-calendar's external
  // drop uses native HTML5 drag events; the day column covers the whole
  // day, so 14:00 is 14/24 down the column.
  const day = page.getByTestId(`calendar-day-${nextWednesday}`);
  await day.scrollIntoViewIfNeeded();
  const dayBox = await day.boundingBox();
  expect(dayBox).not.toBeNull();
  if (!dayBox) throw new Error('missing drag geometry');
  const [created] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().includes('/task-blocks') && response.request().method() === 'POST',
      { timeout: 15_000 },
    ),
    page.dragAndDrop(
      `[data-testid="calendar-task-${task.id}"]`,
      `[data-testid="calendar-day-${nextWednesday}"]`,
      {
        targetPosition: { x: dayBox.width / 2, y: dayBox.height * (14 / 24) },
      },
    ),
  ]);
  expect(created.status()).toBe(201);
  await expect(
    page.getByRole('button', { name: new RegExp(`Drag me, ${nextWednesday} 14:00`) }),
  ).toBeVisible();

  await page.getByRole('button', { name: new RegExp(`Drag me, ${nextWednesday} 14:00`) }).click();
  await expect(page.getByTestId('calendar-selection')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Start focus session' })).toHaveAttribute(
    'href',
    /taskBlockId=/,
  );

  await page.goto('/en/calendar/setup');
  await expect(page.getByRole('heading', { name: 'Set up your week' })).toBeVisible();
  await page.getByTestId('availability-save').click();
  await expect(page.getByText('Saved')).toBeVisible();
  await page.getByTestId('fixed-title').fill('Evening class');
  await page.getByTestId('fixed-submit').click();
  await expect(page.getByText('Evening class')).toBeVisible();
  await page.getByTestId('flexible-title').fill('Evening walk');
  await page.getByTestId('flexible-submit').click();
  await expect(page.getByText('Evening walk')).toBeVisible();

  const setupWarnings = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(
    setupWarnings.violations.filter((violation) =>
      ['serious', 'critical'].includes(violation.impact ?? ''),
    ),
  ).toEqual([]);
});
