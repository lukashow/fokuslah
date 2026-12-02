import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { DomainForm } from './list-actions';
import { TargetSiteRow } from './list-rows';

const patch = vi.hoisted(() => vi.fn());
// The Next router is not mounted in this Vitest render. Navigation is covered in Playwright.
vi.mock('@/i18n/navigation', () => ({ Link: 'a' }));
vi.mock('@/lib/api-client', () => ({ api: { PATCH: patch } }));
vi.mock('@/providers/auth-provider', () => ({
  useAuthStore: (f: (s: { session: { userId: string } }) => unknown) =>
    f({ session: { userId: 'owner' } }),
}));
function mount(node: ReactNode) {
  const messages = {
    blockingLists: {
      domain: 'Domain',
      add: 'Add',
      invalidDomain: 'Invalid domain',
      focus: 'Focus',
      daily: 'Daily',
      focusFlag: 'Focus: {domain}',
      dailyFlag: 'Daily: {domain}',
    },
    catalog: { remove: 'Remove', targets: { remove: 'Remove {value}' } },
  };
  return render(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>
    </NextIntlClientProvider>,
  );
}
afterEach(cleanup);
describe('browser list controls', () => {
  it('rejects invalid input and sends only the normalized registrable domain, never the pasted path or query', async () => {
    const apply = vi.fn().mockResolvedValue(undefined);
    mount(<DomainForm full={false} pending={false} error={null} apply={apply} />);
    const input = screen.getByRole('textbox', { name: 'Domain' });
    fireEvent.change(input, { target: { value: 'localhost' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByRole('alert')).toBeDefined();
    expect(apply).not.toHaveBeenCalled();
    fireEvent.change(input, {
      target: { value: 'https://media.example.co.uk/topic?private=discard#private' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(apply.mock.calls).toEqual([['example.co.uk']]));
    await waitFor(() => expect((input as HTMLInputElement).value).toBe(''));
  });
  it('patches exactly the chosen focus or daily field; neither checkbox rewrites the other flag', async () => {
    patch.mockResolvedValue({ data: {} });
    const id = '40000000-0000-4000-8000-000000000001',
      at = '2026-12-01T00:00:00.000Z';
    mount(
      <ul>
        <TargetSiteRow
          site={{
            id,
            value: 'example.com',
            type: 'DOMAIN',
            category: 'OTHER',
            presetId: null,
            blockInFocusMode: false,
            blockUntilDailyGoal: true,
            createdAt: at,
            updatedAt: at,
          }}
        />
      </ul>,
    );
    const focus = screen.getByRole('checkbox', { name: 'Focus: example.com' }),
      daily = screen.getByRole('checkbox', { name: 'Daily: example.com' });
    fireEvent.click(focus);
    await waitFor(() => expect(patch).toHaveBeenCalledTimes(1));
    await waitFor(() => expect((daily as HTMLInputElement).disabled).toBe(false));
    fireEvent.click(daily);
    await waitFor(() =>
      expect(patch.mock.calls).toEqual([
        [
          '/distraction-targets/{id}',
          { params: { path: { id } }, body: { blockInFocusMode: true } },
        ],
        [
          '/distraction-targets/{id}',
          { params: { path: { id } }, body: { blockUntilDailyGoal: false } },
        ],
      ]),
    );
  });
});
