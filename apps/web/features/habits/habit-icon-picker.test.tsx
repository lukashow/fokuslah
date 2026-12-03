import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { HabitIconName } from '@fokuslah/shared';
import { HabitIconPicker } from './habit-icon-picker';

vi.mock('next-intl', () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
}));

afterEach(cleanup);

function mount(value: HabitIconName = 'target') {
  const onChange = vi.fn();
  render(
    <div>
      <label htmlFor="habit-icon">habits.form.icon</label>
      <HabitIconPicker id="habit-icon" value={value} onChange={onChange} />
    </div>,
  );
  return { onChange };
}

it('shows the selected icon name on the trigger and keeps the picker closed', () => {
  mount('coffee');
  const trigger = screen.getByRole('button', { name: 'habits.form.icon' });
  expect(trigger.textContent).toContain('habits.form.iconValue.coffee');
  // The grid is not rendered until the trigger is clicked.
  expect(screen.queryByRole('grid')).toBeNull();
});

it('opens the full icon grid and selects an icon', () => {
  const { onChange } = mount('target');
  fireEvent.click(screen.getByRole('button', { name: 'habits.form.icon' }));

  const grid = screen.getByRole('grid', { name: 'habits.form.iconGrid' });
  const cells = grid.querySelectorAll('[role="gridcell"]');
  expect(cells.length).toBe(13);
  expect(
    screen.getByRole('gridcell', { name: 'habits.form.iconValue.flame' }).getAttribute('aria-selected'),
  ).toBe('false');
  expect(
    screen.getByRole('gridcell', { name: 'habits.form.iconValue.target' }).getAttribute('aria-selected'),
  ).toBe('true');

  fireEvent.click(screen.getByRole('gridcell', { name: 'habits.form.iconValue.flame' }));
  expect(onChange).toHaveBeenCalledWith('flame');
  // Picking an icon closes the grid.
  expect(screen.queryByRole('grid')).toBeNull();
});

it('marks the current value as selected inside the grid', () => {
  mount('droplet');
  fireEvent.click(screen.getByRole('button', { name: 'habits.form.icon' }));
  expect(
    screen.getByRole('gridcell', { name: 'habits.form.iconValue.droplet' }).getAttribute('aria-selected'),
  ).toBe('true');
});
