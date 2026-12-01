import type { Theme } from '@fokuslah/shared';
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
