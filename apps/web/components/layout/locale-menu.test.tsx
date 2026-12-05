import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { NextIntlClientProvider } from 'next-intl';
import { expect, it, vi } from 'vitest';
import en from '@/messages/en.json';
import ms from '@/messages/ms.json';
import zh from '@/messages/zh-CN.json';
import { LocaleMenu } from './locale-menu';

vi.mock('@/features/users', () => ({
  useMeQuery: () => ({ data: undefined }),
  useUpdatePreferencesMutation: () => ({ mutate: vi.fn() }),
}));
vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/',
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href} role="menuitemradio">
      {children}
    </a>
  ),
}));

it.each([
  ['en', en],
  ['ms', ms],
  ['zh-CN', zh],
] as const)(
  'regression: noncompact locale menu displays real language names in %s',
  async (locale, messages) => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const onError = vi.fn();
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    try {
      await act(async () =>
        root.render(
          <NextIntlClientProvider
            locale={locale}
            messages={messages}
            onError={onError}
            timeZone="UTC"
          >
            <LocaleMenu />
          </NextIntlClientProvider>,
        ),
      );
      await act(async () => container.querySelector('button')?.click());
      expect(
        [...container.querySelectorAll('[role="menuitemradio"]')].map((link) => link.textContent),
      ).toEqual([messages.shell.names.en, messages.shell.names.ms, messages.shell.names['zh-CN']]);
      expect(onError).not.toHaveBeenCalled();
    } finally {
      await act(async () => root.unmount());
      container.remove();
      vi.unstubAllGlobals();
    }
  },
);
