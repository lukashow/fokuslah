import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GoalsForm } from './goals-form';

const api = vi.hoisted(() => ({ GET: vi.fn(), PUT: vi.fn() }));
vi.mock('@/lib/api-client', () => ({ api }));
vi.mock('@/i18n/navigation', () => ({ Link: 'a' }));
vi.mock('next-intl', () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
}));
vi.mock('@/providers/auth-provider', () => ({
  useAuthStore: (read: (state: { session: { userId: string; accessToken: string } }) => unknown) =>
    read({ session: { userId: 'owner', accessToken: 'fixture' } }),
}));

const OVERVIEW = {
  productiveSeconds: 0,
  focusSeconds: 0,
  targetMinutes: null,
  completionPercentCapped: null,
  onTrack: null,
  live: null,
};

let goals: { daily: number | null; weekly: number | null; monthly: number | null } = {
  daily: 120,
  weekly: 600,
  monthly: 2400,
};

beforeEach(() => {
  api.GET.mockReset();
  api.PUT.mockReset();
  api.GET.mockImplementation(async (path: string) =>
    path === '/users/me/goals' ? { data: goals } : { data: OVERVIEW },
  );
  api.PUT.mockImplementation(async (_path: string, init: { body: unknown }) => ({
    data: init.body,
  }));
});

afterEach(() => {
  cleanup();
  goals = { daily: 120, weekly: 600, monthly: 2400 };
});

function mount() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <GoalsForm />
    </QueryClientProvider>,
  );
}

function input(period: 'daily' | 'weekly' | 'monthly'): HTMLInputElement {
  return screen.getByRole('spinbutton', {
    name: `settings.goals.${period}.label`,
  }) as HTMLInputElement;
}

it('seeds the inputs from the stored goals and saves the full document', async () => {
  mount();
  await waitFor(() => expect(input('daily')).toHaveProperty('value', '120'));

  fireEvent.change(input('daily'), { target: { value: '180' } });
  fireEvent.click(screen.getByRole('button', { name: 'settings.goals.save' }));

  await waitFor(() =>
    expect(api.PUT).toHaveBeenCalledWith('/users/me/goals', {
      body: { daily: 180, weekly: 600, monthly: 2400 },
    }),
  );
});

it('stepper buttons increment and decrement by 5 within the bounds', async () => {
  mount();
  await waitFor(() => expect(input('daily')).toHaveProperty('value', '120'));

  fireEvent.click(screen.getByRole('button', { name: 'settings.goals.daily.increase' }));
  expect(input('daily')).toHaveProperty('value', '125');
  fireEvent.click(screen.getByRole('button', { name: 'settings.goals.daily.decrease' }));
  expect(input('daily')).toHaveProperty('value', '120');
});

it('an empty input means the period is not tracked and saves as null', async () => {
  mount();
  await waitFor(() => expect(input('daily')).toHaveProperty('value', '120'));
  fireEvent.change(input('daily'), { target: { value: '' } });
  expect(screen.getByText('settings.goals.daily.required')).toBeTruthy();
  fireEvent.change(input('weekly'), { target: { value: '' } });
  fireEvent.click(screen.getByRole('button', { name: 'settings.goals.save' }));

  await waitFor(() =>
    expect(api.PUT).toHaveBeenCalledWith('/users/me/goals', {
      body: { daily: null, weekly: null, monthly: 2400 },
    }),
  );
});
