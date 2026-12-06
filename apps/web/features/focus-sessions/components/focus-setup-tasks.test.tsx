import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { FocusSetupTasks, sortAvailableTasks, type SetupTask } from './focus-setup-tasks';

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: { count?: number }) =>
    typeof values?.count === 'number' ? `${key}:${values.count}` : key,
}));
vi.mock('@/i18n/navigation', () => ({ Link: 'a' }));

const tasks: SetupTask[] = [
  { id: 'a', title: 'Alpha', priority: 'LOW', dueDate: '2999-01-01' },
  { id: 'b', title: 'Beta', priority: 'HIGH', dueDate: '2000-01-01' },
  { id: 'c', title: 'Gamma', priority: 'MEDIUM', dueDate: null },
  { id: 'd', title: 'Delta', priority: 'HIGH', dueDate: '2999-12-31' },
];

afterEach(() => {
  vi.unstubAllGlobals();
});

it('keeps selected tasks in working order and sorts available tasks by deadline', async () => {
  expect(sortAvailableTasks(tasks).map((task) => task.title)).toEqual([
    'Beta',
    'Alpha',
    'Delta',
    'Gamma',
  ]);

  const element = document.createElement('div');
  document.body.append(element);
  const root = createRoot(element);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);

  try {
    await act(async () =>
      root.render(
        <FocusSetupTasks
          tasks={tasks}
          selectedIds={['d', 'a']}
          max={5}
          onToggle={() => undefined}
          onReorder={() => undefined}
        />,
      ),
    );

    const selected = [...element.querySelectorAll('[data-list="selected"] li label')].map(
      (label) => label.textContent,
    );
    const available = [...element.querySelectorAll('[data-list="available"] li label')].map(
      (label) => label.textContent,
    );
    expect(selected).toEqual(['Delta', 'Alpha']);
    expect(available).toEqual(['Beta', 'Gamma']);

    const overdue = [...element.querySelectorAll('[data-list="available"] li')].find((item) =>
      item.textContent?.includes('Beta'),
    );
    expect(overdue?.textContent).toContain('HIGH');
    expect(overdue?.textContent).toContain('2000-01-01');
    expect(overdue?.querySelector('.text-red-600')).toBeTruthy();
  } finally {
    await act(async () => root.unmount());
    element.remove();
  }
});

it('ignores a stale selected id in the count and available list', async () => {
  const element = document.createElement('div');
  document.body.append(element);
  const root = createRoot(element);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);

  try {
    await act(async () =>
      root.render(
        <FocusSetupTasks
          tasks={tasks}
          selectedIds={['missing']}
          max={5}
          onToggle={() => undefined}
          onReorder={() => undefined}
        />,
      ),
    );

    expect(element.querySelector('[data-list="selected"]')).toBeNull();
    expect(element.textContent).toContain('selectedEmpty');
    expect(element.querySelectorAll('[data-list="available"] li')).toHaveLength(4);
    expect(element.textContent).toContain('count:0');
  } finally {
    await act(async () => root.unmount());
    element.remove();
  }
});
