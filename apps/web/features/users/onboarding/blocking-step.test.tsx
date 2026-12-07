// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { BlockingStep, type PhoneTiming } from './blocking-step';

const setup = vi.hoisted(() => ({
  add: vi.fn(),
  save: vi.fn(),
  continue: vi.fn(),
  previous: {
    webStrategy: 'ALLOWLIST',
    androidFocusEnabled: false,
    androidDailyEnabled: false,
    hasSavedSettings: false,
  },
}));

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/lib/catalog-query', () => ({ useCatalogOwner: () => 'owner' }));
vi.mock('@/stores/auth', () => ({
  getAuthStore: () => ({ getState: () => ({ session: { userId: 'owner' } }) }),
}));
vi.mock('@/components/design', () => ({ PillButton: 'button' }));
vi.mock('@/features/enforcement/list-api', () => ({
  useSitePresets: () => ({
    data: [
      { category: 'GAMING', items: ['steamcommunity.com', 'roblox.com'] },
      { category: 'SOCIAL_MEDIA', items: ['reddit.com'] },
    ],
  }),
}));
vi.mock('@/features/screen-monitoring/api/distractions', () => ({
  useDistractionTargetList: () => ({ data: [{ type: 'DOMAIN', value: 'steamcommunity.com' }] }),
  useCreateDistractionTargets: () => ({ mutateAsync: setup.add }),
}));
vi.mock('@/features/enforcement/blocking-api', () => ({
  useBlockingSettings: () => ({ data: setup.previous }),
  useSaveBlockingSettings: () => ({ mutateAsync: setup.save }),
}));

function Harness({ android = true, dailyGoal = true }: { android?: boolean; dailyGoal?: boolean }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [phone, setPhone] = useState<PhoneTiming | null>(null);
  return (
    <BlockingStep
      selected={selected}
      onSelected={setSelected}
      phone={phone}
      onPhone={setPhone}
      androidAvailable={android}
      dailyGoal={dailyGoal}
      onContinue={setup.continue}
      onBusy={() => undefined}
    />
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  setup.previous.androidFocusEnabled = false;
  setup.previous.androidDailyEnabled = false;
  setup.previous.hasSavedSettings = false;
});
afterEach(cleanup);

function choice(name: string, role: 'checkbox' | 'radio' = 'checkbox') {
  return screen.getByRole<HTMLInputElement>(role, { name });
}

it('starts with zero domains and focus selected, then saves only newly selected domains and the default', async () => {
  render(<Harness />);
  expect(choice('blocking.focus', 'radio').checked).toBe(true);
  expect(choice('blocking.selectAll').getAttribute('aria-checked')).toBe('false');
  expect(screen.getByText('blocking.allowlist')).toBeTruthy();
  expect(setup.save).not.toHaveBeenCalled();
  fireEvent.click(choice('blocking.selectAll'));
  expect(screen.queryByText('reddit.com')).toBeNull();
  fireEvent.click(choice('Reddit'));
  expect(choice('blocking.selectAll').getAttribute('aria-checked')).toBe('mixed');
  fireEvent.click(screen.getByRole('button', { name: 'continue' }));
  await waitFor(() => expect(setup.continue).toHaveBeenCalledTimes(1));
  expect(setup.add).toHaveBeenCalledExactlyOnceWith([
    {
      type: 'DOMAIN',
      value: 'roblox.com',
      category: 'GAMING',
      blockInFocusMode: true,
      blockUntilDailyGoal: false,
    },
  ]);
  expect(setup.save).toHaveBeenCalledExactlyOnceWith({
    androidFocusEnabled: true,
    androidDailyEnabled: false,
  });
});

it('sets only the daily schedule when chosen and a goal exists', async () => {
  render(<Harness />);
  fireEvent.click(choice('blocking.daily', 'radio'));
  fireEvent.click(screen.getByRole('button', { name: 'continue' }));
  await waitFor(() => expect(setup.continue).toHaveBeenCalledTimes(1));
  expect(setup.add).not.toHaveBeenCalled();
  expect(setup.save).toHaveBeenCalledExactlyOnceWith({
    androidFocusEnabled: false,
    androidDailyEnabled: true,
  });
});

it('does not overwrite saved Android options or change them when capability is absent', async () => {
  setup.previous.hasSavedSettings = true;
  const { rerender } = render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'continue' }));
  await waitFor(() => expect(setup.continue).toHaveBeenCalledTimes(1));
  expect(setup.save).not.toHaveBeenCalled();
  rerender(<Harness android={false} dailyGoal={false} />);
  expect(choice('blocking.daily', 'radio').matches(':disabled')).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'continue' }));
  await waitFor(() => expect(setup.continue).toHaveBeenCalledTimes(2));
  expect(setup.save).not.toHaveBeenCalled();
});
