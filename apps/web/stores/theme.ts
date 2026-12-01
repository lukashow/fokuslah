import type { Theme } from '@fokuslah/shared';
import { useEffect, useState } from 'react';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';

interface ThemeState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

/** One client-side owner for the active theme; the preference document is the source. */
export function createThemeStore() {
  return createStore<ThemeState>()((set) => ({
    theme: 'SYSTEM',
    setTheme: (theme) => set({ theme }),
  }));
}

export type ThemeStore = ReturnType<typeof createThemeStore>;
let browserStore: ThemeStore | undefined;

export function getThemeStore(): ThemeStore {
  return typeof window === 'undefined' ? createThemeStore() : (browserStore ??= createThemeStore());
}

/** Client components read the active theme through this hook (never the DOM). */
export function useTheme(): Theme {
  return useStore(getThemeStore(), (state) => state.theme);
}

/** Resolves SYSTEM against the OS preference so atmosphere backgrounds match. */
export function useIsDark(): boolean {
  const theme = useTheme();
  const [systemDark, setSystemDark] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => setSystemDark(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  return theme === 'DARK' || (theme === 'SYSTEM' && systemDark);
}
