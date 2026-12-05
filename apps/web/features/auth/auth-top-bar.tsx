'use client';

import { Suspense, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { APP_ROUTES, type Theme } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { BrandLogo } from '@/components/layout/brand-logo';
import { rebaseAuthNext } from '@/lib/firebase-auth-boundary';
import { LocaleMenu } from '@/components/layout/locale-menu';
import { getThemeStore, useIsDark } from '@/stores/theme';
import { saveAuthAppearance } from './auth-appearance';
import { hourAfterDrag, useCanyonTime } from './canyon-time';

function AuthLocaleMenu() {
  const search = useSearchParams();
  return (
    <LocaleMenu
      compact
      queryForLocale={(locale) => {
        const params = new URLSearchParams(search.toString());
        for (const key of ['oobCode', 'apiKey', 'continueUrl', 'mode', 'lang']) params.delete(key);
        const next = rebaseAuthNext(params.get('next'), locale);
        if (next) params.set('next', next);
        else params.delete('next');
        return params.toString();
      }}
    />
  );
}

/** Brand, home link and appearance controls above the auth forms. */
export function AuthTopBar({ persistAppearance = false }: { persistAppearance?: boolean }) {
  const t = useTranslations('shell');
  const isDark = useIsDark();
  const { timeOfDay, setTimeOfDay } = useCanyonTime();
  const drag = useRef<{ startX: number; startHour: number; moved: boolean } | null>(null);
  const skipClick = useRef(false);

  const toggleTheme = () => {
    const next: Theme = isDark ? 'LIGHT' : 'DARK';
    if (persistAppearance) saveAuthAppearance(next);
    getThemeStore().getState().setTheme(next);
  };

  // Easter egg: dragging the theme toggle sideways scrubs the canyon time.
  const handlePointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    skipClick.current = false;
    drag.current = { startX: event.clientX, startHour: timeOfDay, moved: false };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const current = drag.current;
    if (!current) return;
    const deltaX = event.clientX - current.startX;
    if (Math.abs(deltaX) > 3) current.moved = true;
    if (!current.moved) return;
    setTimeOfDay(hourAfterDrag(current.startHour, deltaX));
  };

  const handlePointerEnd = (event: React.PointerEvent<HTMLButtonElement>) => {
    const current = drag.current;
    drag.current = null;
    if (current?.moved) skipClick.current = true;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handleThemeToggle = () => {
    if (skipClick.current) {
      skipClick.current = false;
      return;
    }
    toggleTheme();
  };

  return (
    <div className="flex items-center justify-between gap-4">
      <BrandLogo href={APP_ROUTES.HOME} name={t('brand')} size="sm" />
      <div className="flex items-center gap-2">
        <Suspense fallback={null}>
          <AuthLocaleMenu />
        </Suspense>
        <button
          type="button"
          onClick={handleThemeToggle}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          title={t('actions.toggleTheme')}
          aria-label={t('actions.toggleTheme')}
          className="grid size-9 touch-none place-items-center rounded-tile border border-black/15 text-ink transition select-none hover:bg-black/5 dark:border-white/15 dark:text-white dark:hover:bg-white/10"
        >
          <Icon name={isDark ? 'sun' : 'moon'} className="size-4" />
        </button>
      </div>
    </div>
  );
}
