'use client';
import { type ReactNode, useEffect, useState } from 'react';
import { useStore } from 'zustand';
import type { Theme } from '@fokuslah/shared';
import { getThemeStore } from '../stores/theme';

export function ThemeProvider({
  children,
  theme = 'SYSTEM',
}: {
  children: ReactNode;
  theme?: Theme;
}) {
  const [store] = useState(() => {
    const created = getThemeStore();
    if (created.getState().theme === 'SYSTEM' && theme !== 'SYSTEM') {
      created.getState().setTheme(theme);
    }
    return created;
  });
  const current = useStore(store, (state) => state.theme);

  // An explicit provider prop (tests, future SSR prefs) wins over the initial store value.
  useEffect(() => {
    if (store.getState().theme !== theme) store.getState().setTheme(theme);
  }, [store, theme]);

  useEffect(() => {
    const root = document.documentElement;
    // "No preference" resolves dark: query light explicitly so dark and
    // no-preference both fall through to the dark default.
    const media = window.matchMedia('(prefers-color-scheme: light)');
    const sync = () =>
      root.classList.toggle('dark', current === 'DARK' || (current === 'SYSTEM' && !media.matches));
    sync();
    if (current === 'SYSTEM') media.addEventListener('change', sync);
    return () => {
      media.removeEventListener('change', sync);
      root.classList.remove('dark');
    };
  }, [current]);
  return children;
}
