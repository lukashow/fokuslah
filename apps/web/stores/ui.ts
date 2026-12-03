'use client';

import { create } from 'zustand';

interface UiState {
  /**
   * True while an immersive focus session runs: the app navigation hides
   * (AppShell) and returns on pause, end or navigation. Never persisted.
   */
  immersive: boolean;
  setImmersive(immersive: boolean): void;
}

/** Cross-feature UI chrome state (architecture/frontend.md §6). */
export const useUiStore = create<UiState>((set) => ({
  immersive: false,
  setImmersive: (immersive) => set({ immersive }),
}));
