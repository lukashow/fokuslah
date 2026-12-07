// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SessionPreparationDialog } from './session-preparation-dialog';

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: { time?: string }) =>
    values?.time ? `${key} ${values.time}` : key,
}));

vi.mock('@/i18n/navigation', () => ({ Link: 'a' }));

vi.mock('@/components/motion/dashboard-motion', () => ({
  ModalOverlay: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  ModalPanel: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-06T10:00:00.000Z'));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const text = {
  anotherMinute: 'anotherMinute',
  extendHint: 'extendHint',
  extendLimit: 'extendLimit',
  quit: 'quit',
  starting: 'starting',
};

function renderDialog(overrides: { busy?: boolean } = {}) {
  const onReady = vi.fn();
  const onQuit = vi.fn();
  render(
    <SessionPreparationDialog busy={overrides.busy ?? false} onReady={onReady} onQuit={onQuit} />,
  );
  return { onReady, onQuit };
}

function button(name: string) {
  return screen.getByRole('button', { name }) as HTMLButtonElement;
}

function disabled(name: string) {
  return button(name).disabled;
}

it('starts at ten seconds and allows an extension immediately', () => {
  renderDialog();
  expect(screen.getByRole('timer').textContent).toBe('0:10');
  expect(disabled(text.anotherMinute)).toBe(false);

  act(() => vi.advanceTimersByTime(5_000));
  expect(screen.getByRole('timer').textContent).toBe('0:05');
});

it('limits extensions to the last 30 seconds and three clicks', () => {
  const { onReady } = renderDialog();

  fireEvent.click(button(text.anotherMinute));
  expect(screen.getByRole('timer').textContent).toBe('1:10');
  expect(disabled(text.anotherMinute)).toBe(true);
  expect(screen.getByText(text.extendHint)).toBeTruthy();

  act(() => vi.advanceTimersByTime(40_000));
  expect(screen.getByRole('timer').textContent).toBe('0:30');
  expect(disabled(text.anotherMinute)).toBe(false);

  fireEvent.click(button(text.anotherMinute));
  expect(disabled(text.anotherMinute)).toBe(true);
  act(() => vi.advanceTimersByTime(60_000));
  fireEvent.click(button(text.anotherMinute));
  expect(disabled(text.anotherMinute)).toBe(true);
  expect(screen.getByText(text.extendLimit)).toBeTruthy();

  act(() => vi.advanceTimersByTime(90_000));
  expect(screen.getByRole('timer').textContent).toBe('0:00');
  expect(onReady).toHaveBeenCalledTimes(1);
});

it('calls quit without starting', () => {
  const { onReady, onQuit } = renderDialog();
  fireEvent.click(button(text.quit));
  expect(onQuit).toHaveBeenCalledTimes(1);
  expect(onReady).not.toHaveBeenCalled();
});

it('locks both actions while the session request is running', () => {
  renderDialog({ busy: true });
  expect(screen.getByRole('timer').textContent).toBe(text.starting);
  expect(disabled(text.anotherMinute)).toBe(true);
  expect(disabled(text.quit)).toBe(true);
  expect(disabled('startDirectly')).toBe(true);
});

it('starts directly once even when the original countdown subsequently expires', () => {
  const { onReady } = renderDialog();
  act(() => vi.advanceTimersByTime(9_750));
  fireEvent.click(button('startDirectly'));
  expect(onReady).toHaveBeenCalledTimes(1);
  act(() => vi.advanceTimersByTime(250));
  fireEvent.click(button('startDirectly'));
  expect(onReady).toHaveBeenCalledTimes(1);
});

it('waits for the initial pause even if preparation expires first', () => {
  const onReady = vi.fn();
  const onQuit = vi.fn();
  const { rerender } = render(
    <SessionPreparationDialog busy={false} waitingForPause onReady={onReady} onQuit={onQuit} />,
  );
  fireEvent.click(button('startDirectly'));
  act(() => vi.advanceTimersByTime(10_000));
  expect(onReady).not.toHaveBeenCalled();
  rerender(<SessionPreparationDialog busy={false} onReady={onReady} onQuit={onQuit} />);
  expect(onReady).toHaveBeenCalledTimes(1);
});
