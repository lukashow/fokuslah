import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { AuthTopBar } from './auth-top-bar';
import { CanyonTimeProvider, useCanyonTime } from './canyon-time';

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

function CanyonTimeProbe() {
  const { timeOfDay } = useCanyonTime();
  return <span data-testid="canyon-time">{timeOfDay}</span>;
}

afterEach(() => {
  vi.useRealTimers();
});

it('renders the language switch next to theme and preserves the auth query', async () => {
  const element = document.createElement('div');
  document.body.append(element);
  const root = createRoot(element);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  try {
    await act(async () =>
      root.render(
        <CanyonTimeProvider>
          <AuthTopBar />
        </CanyonTimeProvider>,
      ),
    );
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

it('scrubs the canyon time when the theme toggle is dragged sideways', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-06T12:00:00'));

  const element = document.createElement('div');
  document.body.append(element);
  const root = createRoot(element);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);

  try {
    await act(async () =>
      root.render(
        <CanyonTimeProvider>
          <AuthTopBar />
          <CanyonTimeProbe />
        </CanyonTimeProvider>,
      ),
    );

    const toggle = element.querySelector<HTMLButtonElement>('[aria-label="actions.toggleTheme"]');
    expect(element.querySelector('[data-testid="canyon-time"]')?.textContent).toBe('12');

    await act(async () => {
      toggle?.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 100 }));
      toggle?.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 196 }));
      toggle?.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 196 }));
      toggle?.click();
    });

    expect(element.querySelector('[data-testid="canyon-time"]')?.textContent).toBe('18');
  } finally {
    await act(async () => root.unmount());
    element.remove();
    vi.unstubAllGlobals();
  }
});
