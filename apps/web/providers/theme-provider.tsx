'use client';
import { type ReactNode, useEffect } from 'react';
import type { Theme } from '@fokuslah/shared';

export function ThemeProvider({
  children,
  theme = 'SYSTEM',
}: {
  children: ReactNode;
  theme?: Theme;
}) {
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () =>
      root.classList.toggle('dark', theme === 'DARK' || (theme === 'SYSTEM' && media.matches));
    sync();
    if (theme === 'SYSTEM') media.addEventListener('change', sync);
    return () => {
      media.removeEventListener('change', sync);
      root.classList.remove('dark');
    };
  }, [theme]);
  return children;
}
