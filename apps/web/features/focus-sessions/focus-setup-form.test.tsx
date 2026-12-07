// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, expect, it, vi } from 'vitest';
import en from '../../messages/en.json';
import { FocusSetupForm } from './focus-setup-form';

const port = vi.hoisted(() => ({
  item: {
    id: '00000000-0000-4000-8000-000000000001',
    title: 'Implement traversal',
    notes: 'Handle empty trees',
    priority: 'MEDIUM',
    dueDate: null,
    status: 'TODO',
  },
  cameraConsent: false,
  faceReady: false,
  draft: { isPending: false, isError: false, mutate: vi.fn() },
}));
vi.mock('next/navigation', () => ({
  useSearchParams: () => ({ get: (key: string) => (key === 'task' ? port.item.id : null) }),
}));
vi.mock('@/i18n/navigation', () => ({ Link: 'a', useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/features/tasks', () => ({
  useTasksQuery: () => ({ isSuccess: true, data: { items: [port.item] } }),
}));
vi.mock('@/features/enforcement/blocking-api', () => ({
  useBlockingSettings: () => ({}),
  useSaveBlockingSettings: () => ({}),
}));
vi.mock('@/providers/realtime-provider', () => ({
  useRealtimeSocket: () => ({ connectionId: null }),
}));
vi.mock('@/features/screen-monitoring/api/screen-checks', () => ({
  useScreenPreferences: () => ({
    data: {
      monitoringDefaults: {},
      monitoringConsentAt: port.cameraConsent ? '2026-12-08T00:00:00.000Z' : null,
    },
  }),
}));
vi.mock('@/features/screen-monitoring/components/screen-setup', () => ({
  useScreenSetup: () => ({ selected: false }),
}));
vi.mock('./components/focus-proctoring-panel', () => ({
  FocusProctoringPanel: function Panel({
    selection,
    cameraConsented,
    onFaceReadyChange,
    onSelectionChange,
  }: {
    selection: { components: string[]; mobileAppBlocking: boolean };
    cameraConsented: boolean;
    onFaceReadyChange: (ready: boolean) => void;
    onSelectionChange: (selection: { components: string[]; mobileAppBlocking: boolean }) => void;
  }) {
    const ready = port.faceReady;
    useEffect(
      () => onFaceReadyChange(cameraConsented && ready),
      [cameraConsented, ready, onFaceReadyChange],
    );
    const selected = selection.components.includes('FACE');
    return (
      <button
        type="button"
        aria-pressed={selected}
        onClick={() =>
          onSelectionChange({
            ...selection,
            components: selected ? [] : ['FACE'],
          })
        }
      >
        Fixture face
      </button>
    );
  },
}));
vi.mock('./hooks', () => ({
  useStartFocusSessionMutation: () => ({}),
  useGenerateSessionDraftMutation: () => port.draft,
  usePickSessionTasksMutation: () => ({}),
  useActiveFocusSessionQuery: () => ({}),
  useEndFocusSessionMutation: () => ({}),
}));

const form = () => (
  <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
    <FocusSetupForm />
  </NextIntlClientProvider>
);

afterEach(cleanup);

it('shows session generation progress and drops a draft when the selected task details changed', async () => {
  const view = render(form());
  const start = () => fireEvent.click(screen.getByRole('button', { name: 'Generate for me' }));
  await waitFor(() =>
    expect(screen.getByLabelText<HTMLInputElement>('Session name').value).toBe(
      'Implement traversal',
    ),
  );
  start();
  expect(port.draft.mutate).toHaveBeenCalledWith([port.item.id], expect.any(Object));
  port.draft.isPending = true;
  view.rerender(form());
  const progress = screen.getByRole<HTMLButtonElement>('button', { name: 'Generating…' });
  expect(progress.disabled).toBe(true);
  fireEvent.click(progress);
  expect(port.draft.mutate).toHaveBeenCalledTimes(1);

  port.item = { ...port.item, notes: 'Also handle duplicate keys' };
  port.draft.isPending = false;
  view.rerender(form());
  const draft = {
    name: 'Tree practice',
    category: 'STUDY',
    description: 'Implement and test traversal.',
  };
  act(() => port.draft.mutate.mock.calls[0]?.[1].onSuccess(draft));
  expect(screen.queryByDisplayValue(draft.name)).toBeNull();

  start();
  act(() => port.draft.mutate.mock.calls[1]?.[1].onSuccess(draft));
  expect(screen.getByDisplayValue(draft.name)).toBeTruthy();
  expect(screen.getByDisplayValue(draft.description)).toBeTruthy();
});

it('preselects face only when ready and retains a manual opt-out after readiness changes', async () => {
  port.cameraConsent = true;
  port.faceReady = false;
  try {
    const view = render(form());
    const face = () => screen.getByRole('button', { name: 'Fixture face' });
    expect(face().getAttribute('aria-pressed')).toBe('false');
    port.faceReady = true;
    view.rerender(form());
    await waitFor(() => expect(face().getAttribute('aria-pressed')).toBe('true'));
    fireEvent.click(face());
    expect(face().getAttribute('aria-pressed')).toBe('false');
    port.faceReady = false;
    view.rerender(form());
    port.faceReady = true;
    view.rerender(form());
    expect(face().getAttribute('aria-pressed')).toBe('false');
  } finally {
    port.cameraConsent = false;
    port.faceReady = false;
  }
});
