'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import Image from 'next/image';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { useTranslations } from 'next-intl';
import { APP_ROUTES, type Theme } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';
import { BrandLogo } from '@/components/layout/brand-logo';
import { getThemeStore, useIsDark } from '@/stores/theme';
import { useLogoutMutation } from '@/features/auth';
import { useMeQuery, useProfileAvatar, useUpdatePreferencesMutation } from '@/features/users';
import { APP_NAV, isNavActive } from './nav';

const EASE = [0.22, 1, 0.36, 1] as const;

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.slice(0, 2).map((part) => part[0] ?? '');
  return letters.join('').toUpperCase() || 'F';
}

/**
 * Top bar of the supplied design: the desktop pill navigation, theme toggle,
 * notifications affordance and the avatar account menu. On mobile the pill
 * nav is replaced by an animated drawer opened from the menu button.
 */
export function AppHeader() {
  const t = useTranslations('shell');
  const pathname = usePathname();
  const router = useRouter();
  const me = useMeQuery();
  const logout = useLogoutMutation();
  const updatePreferences = useUpdatePreferencesMutation();
  const reduced = useReducedMotion();
  const [accountOpen, setAccountOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);

  const isDark = useIsDark();
  const displayName = me.data?.onboarding.displayNameRequired
    ? t('brand')
    : (me.data?.displayName ?? t('brand'));
  const avatar = useProfileAvatar(me.data?.id, me.data?.hasProfileAvatar === true);

  const toggleTheme = () => {
    const next: Theme = isDark ? 'LIGHT' : 'DARK';
    const store = getThemeStore();
    const previous = store.getState().theme;
    store.getState().setTheme(next);
    updatePreferences.mutate(
      { theme: next },
      { onError: () => store.getState().setTheme(previous) },
    );
  };

  const signOut = () => {
    setAccountOpen(false);
    setNavOpen(false);
    logout.mutate(undefined, { onSettled: () => router.push(APP_ROUTES.LOGIN) });
  };

  useEffect(() => {
    if (!accountOpen) return;
    const onPointer = (event: PointerEvent) => {
      if (!accountRef.current?.contains(event.target as Node)) setAccountOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAccountOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [accountOpen]);

  useEffect(() => {
    if (!navOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNavOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', onKey);
    };
  }, [navOpen]);

  return (
    <header className="mb-7 flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <BrandLogo href={APP_ROUTES.DASHBOARD} name={t('brand')} size="sm" />
        <nav
          aria-label={t('nav.label')}
          data-tour="nav"
          className="design-scrollbar hidden max-w-full items-center gap-1 overflow-x-auto rounded-control border border-black/5 bg-white/75 p-1.5 dark:border-white/10 dark:bg-white/5 md:flex"
        >
          {APP_NAV.map((item) => {
            const active = isNavActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'whitespace-nowrap rounded-control px-3.5 py-2 text-xs font-medium transition-colors sm:px-4 sm:text-sm',
                  active
                    ? 'bg-ink text-white shadow-sm'
                    : 'text-muted-foreground hover:text-ink dark:hover:text-white',
                )}
              >
                {t(`nav.${item.labelKey}`)}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={toggleTheme}
          title={t('actions.toggleTheme')}
          aria-label={t('actions.toggleTheme')}
          className="grid size-10 place-items-center rounded-control border border-black/5 bg-white/90 text-ink shadow-sm transition hover:bg-white dark:border-white/10 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
        >
          <Icon name={isDark ? 'sun' : 'moon'} className="size-4" />
        </button>

        <div ref={accountRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setAccountOpen((open) => !open);
              setNavOpen(false);
            }}
            aria-haspopup="menu"
            aria-expanded={accountOpen}
            aria-label={t('actions.accountSettings')}
            title={`${displayName} · ${t('actions.accountSettings')}`}
            className="grid size-10 place-items-center overflow-hidden rounded-full bg-lavender text-xs font-semibold text-ink shadow-sm transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            {avatar.url ? (
              <Image
                src={avatar.url}
                alt=""
                width={40}
                height={40}
                unoptimized
                className="size-10 object-cover"
              />
            ) : (
              initialsOf(displayName)
            )}
          </button>

          <AnimatePresence>
            {accountOpen ? (
              <motion.div
                role="menu"
                aria-label={t('actions.accountSettings')}
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
                animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
                transition={reduced ? { duration: 0.1 } : { duration: 0.22, ease: EASE }}
                className="absolute right-0 z-50 mt-2 w-48 overflow-hidden rounded-tile border border-black/5 bg-white p-1.5 shadow-xl dark:border-white/10 dark:bg-[#1d1e24]"
              >
                <Link
                  role="menuitem"
                  href={APP_ROUTES.SETTINGS_PREFERENCES}
                  prefetch
                  onClick={() => setAccountOpen(false)}
                  className="flex items-center gap-2 rounded-control px-3 py-2 text-sm font-medium text-ink transition hover:bg-black/5 dark:text-white dark:hover:bg-white/10"
                >
                  <Icon name="settings" className="size-4" />
                  {t('nav.settings')}
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  onClick={signOut}
                  disabled={logout.isPending}
                  className="flex w-full items-center gap-2 rounded-control px-3 py-2 text-left text-sm font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-500/10"
                >
                  <Icon name="logout" className="size-4" />
                  {t('actions.signOut')}
                </button>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        <button
          type="button"
          onClick={() => {
            setNavOpen(true);
            setAccountOpen(false);
          }}
          aria-label={t('actions.openMenu')}
          title={t('actions.openMenu')}
          className="grid size-10 place-items-center rounded-control border border-black/5 bg-white/90 text-ink shadow-sm transition hover:bg-white dark:border-white/10 dark:bg-white/10 dark:text-white dark:hover:bg-white/15 md:hidden"
        >
          <Icon name="menu" className="size-4" />
        </button>
      </div>

      <AnimatePresence>
        {navOpen ? (
          <>
            <motion.div
              key="mobile-nav-scrim"
              className="fixed inset-0 z-40 bg-ink/40 md:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12 }}
              onClick={() => setNavOpen(false)}
              aria-hidden="true"
            />
            <motion.aside
              key="mobile-nav"
              role="dialog"
              aria-modal="true"
              aria-labelledby="mobile-nav-title"
              initial={reduced ? { opacity: 0 } : { opacity: 0, x: -24 }}
              animate={reduced ? { opacity: 1 } : { opacity: 1, x: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, x: -24 }}
              transition={reduced ? { duration: 0.1 } : { duration: 0.22, ease: EASE }}
              className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col gap-4 overflow-y-auto bg-white p-5 shadow-xl dark:bg-[#1d1e24] md:hidden"
            >
              <div className="flex items-center justify-between gap-3">
                <div onClick={() => setNavOpen(false)}>
                  <BrandLogo href={APP_ROUTES.DASHBOARD} name={t('brand')} size="sm" />
                </div>
                <button
                  type="button"
                  onClick={() => setNavOpen(false)}
                  aria-label={t('actions.closeMenu')}
                  title={t('actions.closeMenu')}
                  className="grid size-9 place-items-center rounded-control text-muted-foreground transition hover:bg-black/5 hover:text-ink dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <Icon name="x" className="size-4" />
                </button>
              </div>
              <h2 id="mobile-nav-title" className="sr-only">
                {t('nav.label')}
              </h2>
              <nav aria-label={t('nav.label')} className="flex flex-col gap-1">
                {APP_NAV.map((item) => {
                  const active = isNavActive(pathname, item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch
                      aria-current={active ? 'page' : undefined}
                      onClick={() => setNavOpen(false)}
                      className={cn(
                        'flex items-center gap-3 rounded-control px-3 py-2.5 text-sm font-medium transition-colors',
                        active
                          ? 'bg-ink text-white shadow-sm dark:bg-white dark:text-ink'
                          : 'text-muted-foreground hover:bg-black/5 hover:text-ink dark:hover:bg-white/10 dark:hover:text-white',
                      )}
                    >
                      <Icon name={item.icon} className="size-4" />
                      {t(`nav.${item.labelKey}`)}
                    </Link>
                  );
                })}
              </nav>
              <div className="mt-auto flex flex-col gap-1 border-t border-black/5 pt-3 dark:border-white/10">
                <Link
                  href={APP_ROUTES.SETTINGS_PREFERENCES}
                  prefetch
                  onClick={() => setNavOpen(false)}
                  className="flex items-center gap-3 rounded-control px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-black/5 hover:text-ink dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <Icon name="settings" className="size-4" />
                  {t('nav.settings')}
                </Link>
                <button
                  type="button"
                  onClick={signOut}
                  disabled={logout.isPending}
                  className="flex items-center gap-3 rounded-control px-3 py-2.5 text-left text-sm font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-500/10"
                >
                  <Icon name="logout" className="size-4" />
                  {t('actions.signOut')}
                </button>
              </div>
            </motion.aside>
          </>
        ) : null}
      </AnimatePresence>
    </header>
  );
}
