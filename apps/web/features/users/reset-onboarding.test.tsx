import type { ReactNode } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => ({
  mutate: vi.fn(),
  pending: false,
  failed: false,
}));

vi.mock('next-intl', () => ({
  useLocale: () => 'en',
  useTranslations: () => (key: string) => key,
}));
vi.mock('@/components/design', () => ({
  Surface: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  Badge: ({ children }: { children?: ReactNode }) => <span>{children}</span>,
  PillButton: ({
    children,
    onClick,
    disabled,
  }: {
    children?: ReactNode;
    onClick?: () => void;
    disabled?: boolean;
  }) => (
    <button type="button" onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
}));
vi.mock('./hooks', () => ({
  useResetOnboardingMutation: () => ({
    mutate: fixture.mutate,
    isPending: fixture.pending,
    isError: fixture.failed,
  }),
}));

const { ResetOnboarding } = await import('./reset-onboarding');

const assign = vi.fn();

beforeEach(() => {
  fixture.mutate.mockReset();
  fixture.pending = false;
  fixture.failed = false;
  assign.mockReset();
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { ...window.location, assign },
  });
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
});

afterEach(cleanup);

describe('ResetOnboarding', () => {
  it('asks for confirmation before resetting', () => {
    render(<ResetOnboarding />);
    expect(document.querySelector('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'action' }));

    expect(document.querySelector('dialog')?.hasAttribute('open')).toBe(true);
    expect(fixture.mutate).not.toHaveBeenCalled();
  });

  it('resets and reloads into the wizard only after confirming', () => {
    fixture.mutate.mockImplementation((_input, options?: { onSuccess?: () => void }) => {
      options?.onSuccess?.();
    });
    render(<ResetOnboarding />);

    fireEvent.click(screen.getByRole('button', { name: 'action' }));
    fireEvent.click(screen.getByRole('button', { name: 'confirm' }));

    expect(fixture.mutate).toHaveBeenCalledTimes(1);
    expect(assign).toHaveBeenCalledWith('/en/onboarding');
  });

  it('keeps the dialog open and shows the error when the reset fails', () => {
    fixture.failed = true;
    render(<ResetOnboarding />);

    fireEvent.click(screen.getByRole('button', { name: 'action' }));

    expect(screen.getByRole('alert').textContent).toBe('error');
  });
});
