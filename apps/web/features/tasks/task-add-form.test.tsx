// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, expect, it, vi } from 'vitest';
import en from '../../messages/en.json';
import { TaskAddForm } from './task-add-form';

const port = vi.hoisted(() => ({
  fill: { mutate: vi.fn(), isPending: false },
  create: { mutate: vi.fn(), isPending: false, isError: false },
}));

vi.mock('@/i18n/navigation', () => ({ Link: 'a' }));
vi.mock('./hooks', () => ({
  useFillTaskMutation: () => port.fill,
  useCreateTaskMutation: () => port.create,
}));
vi.mock('./task-plan-dialog', () => ({ TaskPlanDialog: () => null }));

const form = () => (
  <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
    <TaskAddForm />
  </NextIntlClientProvider>
);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  port.fill.isPending = false;
});

it('passes optional details to AI, shows progress, and saves them as task notes', () => {
  const view = render(form());
  fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Write' } });
  const notes = screen.getByLabelText(/Task details/);
  expect(notes.classList.contains('rounded-md')).toBe(true);
  expect(notes.classList.contains('rounded-control')).toBe(false);
  fireEvent.change(notes, { target: { value: '  Outline two examples.  ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Fill it for me' }));
  expect(port.fill.mutate).toHaveBeenCalledWith(
    { title: 'Write', notes: 'Outline two examples.' },
    expect.any(Object),
  );
  port.fill.isPending = true;
  view.rerender(form());
  const pending = screen.getByRole<HTMLButtonElement>('button', { name: 'Generating…' });
  expect(pending.disabled).toBe(true);
  expect(screen.getByRole('status').textContent).toBe('Generating…');
  fireEvent.click(pending);
  expect(port.fill.mutate).toHaveBeenCalledTimes(1);
  port.fill.isPending = false;
  act(() =>
    port.fill.mutate.mock.calls[0]?.[1].onSuccess({ priority: 'HIGH', estimatedMinutes: 45 }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Add task' }));
  expect(port.create.mutate).toHaveBeenCalledWith(
    { title: 'Write', notes: 'Outline two examples.', estimatedMinutes: 45, priority: 'HIGH' },
    expect.any(Object),
  );
});

it('ignores a stale result and keeps title-only tasks supported', () => {
  render(form());
  fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Write' } });
  fireEvent.click(screen.getByRole('button', { name: 'Fill it for me' }));
  expect(port.fill.mutate).toHaveBeenCalledWith({ title: 'Write' }, expect.any(Object));
  fireEvent.change(screen.getByLabelText(/Task details/), { target: { value: 'New scope' } });
  act(() =>
    port.fill.mutate.mock.calls[0]?.[1].onSuccess({ priority: 'HIGH', estimatedMinutes: 45 }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Add task' }));
  expect(port.create.mutate).toHaveBeenCalledWith(
    { title: 'Write', notes: 'New scope', priority: 'MEDIUM' },
    expect.any(Object),
  );
});
