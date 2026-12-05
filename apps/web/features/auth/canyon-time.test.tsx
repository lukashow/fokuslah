import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { CanyonTimeProvider, hourAfterDrag, useCanyonTime } from './canyon-time';

function TimeProbe() {
  const { timeOfDay } = useCanyonTime();
  return <span data-testid="canyon-time">{timeOfDay}</span>;
}

afterEach(() => {
  vi.useRealTimers();
});

it('maps horizontal drag distance onto a wrapped 24-hour clock', () => {
  expect(hourAfterDrag(6, 0)).toBe(6);
  expect(hourAfterDrag(6, 96)).toBe(12);
  expect(hourAfterDrag(6, -96)).toBe(0);
  expect(hourAfterDrag(23, 32)).toBe(1);
});

it('follows the device clock until a manual hour is set', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-06T09:30:00'));

  const element = document.createElement('div');
  document.body.append(element);
  const root = createRoot(element);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);

  try {
    await act(async () =>
      root.render(
        <CanyonTimeProvider>
          <TimeProbe />
        </CanyonTimeProvider>,
      ),
    );
    expect(element.textContent).toBe('9.5');
  } finally {
    await act(async () => root.unmount());
    element.remove();
    vi.unstubAllGlobals();
  }
});
