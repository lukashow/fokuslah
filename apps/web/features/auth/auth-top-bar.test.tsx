import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { AuthTopBar } from './auth-top-bar';

vi.mock('next/navigation', () => ({
  useSearchParams: () =>
    new URLSearchParams('next=%2Fen%2Ffocus%3Ftab%3Dweek&legacy=1&reauth=delete'),
}));
vi.mock('next-intl', () => ({
  useLocale: () => 'en',
  useTranslations: () => (key: string) => key,
}));
vi.mock('@/components/layout/brand-logo', () => ({ BrandLogo: () => <span>Test brand</span> }));
vi.mock('@/stores/theme', () => ({ useIsDark: () => false, getThemeStore: vi.fn() }));
vi.mock('@/features/users', () => ({
  useMeQuery: () => ({ data: undefined }),
  useUpdatePreferencesMutation: () => ({ mutate: vi.fn() }),
}));
vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/login',
  Link: ({
    href,
    locale,
    children,
  }: {
    href: string;
    locale: string;
    children: React.ReactNode;
  }) => (
    <a href={'/' + locale + href} role="menuitemradio">
      {children}
    </a>
  ),
}));

it('renders the language switch next to theme and preserves the auth query', async () => {
  const element = document.createElement('div');
  document.body.append(element);
  const root = createRoot(element);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  try {
    await act(async () => root.render(<AuthTopBar />));
    const locale = element.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]');
    expect(locale?.textContent).toBe('EN');
    expect(
      locale?.parentElement?.parentElement?.querySelector('[aria-label="actions.toggleTheme"]'),
    ).toBeTruthy();
    await act(async () => locale?.click());
    const links = [...element.querySelectorAll('a[role="menuitemradio"]')];
    expect(links.map((link) => link.textContent)).toEqual(['EN', 'BM', '中文']);
    expect(links[2]?.getAttribute('href')).toBe(
      '/zh-CN/login?next=%2Fzh-CN%2Ffocus%3Ftab%3Dweek&legacy=1&reauth=delete',
    );
  } finally {
    await act(async () => root.unmount());
    element.remove();
    vi.unstubAllGlobals();
  }
});
