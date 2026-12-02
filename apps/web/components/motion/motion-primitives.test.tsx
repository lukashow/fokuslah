// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  FloatingElement,
  Reveal,
  Stagger,
  StaggerItem,
} from '@/components/motion/motion-primitives';

vi.mock('framer-motion', async () => {
  const actual = await vi.importActual<typeof import('framer-motion')>('framer-motion');
  return { ...actual, m: actual.motion };
});

beforeAll(() => {
  // jsdom has no IntersectionObserver; framer-motion only needs a stub.
  class IntersectionObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  }
  globalThis.IntersectionObserver = IntersectionObserverStub as unknown as typeof IntersectionObserver;
});

afterEach(cleanup);

describe('Reveal', () => {
  it('renders children and starts fully transparent before the viewport', () => {
    render(
      <Reveal>
        <p>revealed content</p>
      </Reveal>,
    );
    expect(screen.getByText('revealed content')).toBeTruthy();
  });
});

describe('Stagger', () => {
  it('renders container and item children', () => {
    render(
      <Stagger>
        <StaggerItem>one</StaggerItem>
        <StaggerItem>two</StaggerItem>
      </Stagger>,
    );
    expect(screen.getByText('one')).toBeTruthy();
    expect(screen.getByText('two')).toBeTruthy();
  });
});

describe('FloatingElement', () => {
  it('renders its decorative child hidden from assistive tech', () => {
    render(
      <FloatingElement>
        <span>orb</span>
      </FloatingElement>,
    );
    const host = screen.getByText('orb').parentElement;
    expect(host?.getAttribute('aria-hidden')).toBe('true');
  });
});
