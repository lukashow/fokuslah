// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { ViolationOverlay } from './violation-overlay';

import messages from '@/messages/en.json';

function renderOverlay(props?: Partial<Parameters<typeof ViolationOverlay>[0]>) {
  const defaults = {
    sources: ['FACE_ABSENT' as const],
    startedAt: Date.now(),
    onAcknowledge: vi.fn(),
    ...props,
  };
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <ViolationOverlay {...defaults} />
    </NextIntlClientProvider>,
  );
}

describe('ViolationOverlay', () => {
  afterEach(() => cleanup());
  it('renders the title and source', () => {
    const { container } = renderOverlay();
    expect(container.querySelector('[role="alertdialog"]')).toBeTruthy();
    expect(screen.getAllByText("Let's get back to focus").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Your face is not visible')).toBeTruthy();
  });

  it('shows the "I\'m back" button', () => {
    renderOverlay();
    expect(screen.getByRole('button', { name: "I'm back" })).toBeTruthy();
  });

  it('calls onAcknowledge when button is clicked', () => {
    const onAck = vi.fn();
    renderOverlay({ onAcknowledge: onAck });
    fireEvent.click(screen.getByRole('button', { name: "I'm back" }));
    expect(onAck).toHaveBeenCalledTimes(1);
  });

  it('calls onAcknowledge on Escape key', () => {
    const onAck = vi.fn();
    const { container } = renderOverlay({ onAcknowledge: onAck });
    const overlay = container.querySelector('[role="alertdialog"]')!;
    fireEvent.keyDown(overlay, { key: 'Escape' });
    expect(onAck).toHaveBeenCalledTimes(1);
  });

  it('renders multiple sources as chips', () => {
    renderOverlay({
      sources: ['FACE_ABSENT', 'PHONE_IN_HAND'],
    });
    expect(screen.getByText('Phone detected in hand')).toBeTruthy();
  });
});
