// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, expect, it, vi } from 'vitest';
import en from '../../messages/en.json';
import { FocusSessionSummaryView } from './focus-session-summary-view';
import { FocusHistoryView } from './focus-history-view';

const port = vi.hoisted(() => ({
  detail: {
    isError: true,
    data: undefined as
      { session: { tasks: []; monitoringConfig: { components: string[] } } } | undefined,
    refetch: vi.fn(),
  },
}));
vi.mock('@/i18n/navigation', () => ({ Link: 'a' }));
vi.mock('./hooks', () => ({
  useFocusSessionQuery: () => port.detail,
  useFocusSessionSummaryQuery: () => ({
    data: {
      name: 'Study',
      status: 'COMPLETED',
      startedAt: '2026-01-01T08:00:00Z',
      metrics: {
        focusSeconds: 1000,
        productiveSeconds: 997,
        productivityPercent: 99.7,
        breakSeconds: 0,
        pausedSeconds: 0,
        violationCount: 1,
        perTask: [],
      },
      goals: { daily: null, weekly: null, monthly: null },
      tasksAdded: [],
      tasksCompleted: [],
    },
  }),
  useSessionAiSummaryQuery: () => ({
    data: { summary: 'Good focus.', recommendations: ['Keep going.'] },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useFocusSessionHistoryQuery: () => ({
    data: {
      items: [
        {
          id: 'study',
          name: 'Study',
          status: 'COMPLETED',
          startedAt: '2026-01-01T08:00:00Z',
          productivityPercent: 99.7,
        },
        {
          id: 'empty',
          name: 'Empty',
          status: 'ABORTED',
          startedAt: '2026-01-01T08:00:00Z',
          productivityPercent: null,
        },
      ],
    },
  }),
}));
vi.mock('@/features/screen-monitoring/components/screen-timeline', () => ({
  ScreenTimeline: () => <div>Authorized timeline</div>,
}));

afterEach(() => {
  cleanup();
  port.detail.data = undefined;
  port.detail.isError = true;
  port.detail.refetch.mockReset();
});

it('regression: summary offers timeline retry when session detail fails (FR-SCR-20)', () => {
  const content = () => (
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      <FocusSessionSummaryView sessionId="study" />
    </NextIntlClientProvider>
  );
  const view = render(content());
  expect(screen.getByRole('alert').textContent).toBe(en.screen.error);
  fireEvent.click(screen.getByRole('button', { name: en.screen.retry }));
  expect(port.detail.refetch).toHaveBeenCalledOnce();
  port.detail.isError = false;
  port.detail.data = { session: { tasks: [], monitoringConfig: { components: ['SCREEN'] } } };
  view.rerender(content());
  expect(screen.getByText('Authorized timeline')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('regression: summary and history keep 99.7% and null stays unavailable (BR-PRD-05)', () => {
  render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      <FocusSessionSummaryView sessionId="study" />
      <FocusHistoryView />
    </NextIntlClientProvider>,
  );
  expect(screen.getAllByText('99.7%').length).toBeGreaterThan(0);
  expect(screen.getAllByText('99.7% productive').length).toBeGreaterThan(0);
  expect(screen.getByText(en.focus.history.notAvailable)).toBeTruthy();
});
