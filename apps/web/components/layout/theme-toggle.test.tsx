// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextIntlClientProvider } from 'next-intl';
import messages from '../../messages/en.json';
import { getThemeStore } from '../../stores/theme';
import { ThemeToggle } from './theme-toggle';

vi.mock('@/features/users', () => ({
  useMeQuery: () => ({ data: undefined }),
  useUpdatePreferencesMutation: () => ({ mutate: vi.fn() }),
}));

function renderToggle() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <ThemeToggle />
    </NextIntlClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  getThemeStore().getState().setTheme('SYSTEM');
  vi.unstubAllGlobals();
});

describe('ThemeToggle', () => {
  it('shows the dark-state control when SYSTEM resolves dark (OS prefers dark)', () => {
    // No light preference (dark or unset) resolves dark.
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: query.includes('light') ? false : true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    getThemeStore().getState().setTheme('SYSTEM');
    renderToggle();
    // Dark state: sun icon, aria-pressed true (mirrors the rendered .dark CSS).
    const button = document.querySelector('button');
    expect(button?.getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('.icon-\\[tabler--sun\\]')).toBeTruthy();
  });

  it('shows the light-state control when the OS explicitly prefers light', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: query.includes('light') ? true : false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    getThemeStore().getState().setTheme('SYSTEM');
    renderToggle();
    const button = document.querySelector('button');
    expect(button?.getAttribute('aria-pressed')).toBe('false');
    expect(document.querySelector('.icon-\\[tabler--moon\\]')).toBeTruthy();
  });
});
