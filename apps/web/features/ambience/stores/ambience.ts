'use client';

import { create } from 'zustand';

export type LoopMode = 'off' | 'all' | 'one';

interface AmbienceState {
  musicAssetId: string | null;
  backgroundAssetId: string | null;
  youtubeVideoId: string | null;
  currentId: string | null;
  isPlaying: boolean;
  volume: number;
  loop: LoopMode;
  shuffle: boolean;
  setSelection(input: {
    musicAssetId?: string | null;
    backgroundAssetId?: string | null;
    youtubeVideoId?: string | null;
  }): void;
  play(id?: string): void;
  pause(): void;
  toggle(): void;
  setVolume(volume: number): void;
  cycleLoop(): void;
  toggleShuffle(): void;
  setCurrent(id: string | null): void;
}

/** Client-only ambience state; the catalog and preferences stay in Query. */
export const useAmbienceStore = create<AmbienceState>((set) => ({
  musicAssetId: null,
  backgroundAssetId: null,
  youtubeVideoId: null,
  currentId: null,
  isPlaying: false,
  volume: 50,
  loop: 'off',
  shuffle: false,
  setSelection: (input) =>
    set((state) => ({
      ...state,
      ...input,
      ...(input.musicAssetId !== undefined ? { currentId: input.musicAssetId } : {}),
    })),
  play: (id) => set((state) => ({ currentId: id ?? state.currentId, isPlaying: true })),
  pause: () => set({ isPlaying: false }),
  toggle: () => set((state) => ({ isPlaying: !state.isPlaying })),
  setVolume: (volume) => set({ volume }),
  cycleLoop: () =>
    set((state) => ({ loop: state.loop === 'off' ? 'all' : state.loop === 'all' ? 'one' : 'off' })),
  toggleShuffle: () => set((state) => ({ shuffle: !state.shuffle })),
  setCurrent: (currentId) => set({ currentId }),
}));
