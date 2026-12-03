'use client';

import { create } from 'zustand';

export type LoopMode = 'off' | 'all' | 'one';

interface AmbienceState {
  musicAssetId: string | null;
  backgroundAssetId: string | null;
  youtubeVideoId: string | null;
  /** YouTube ambience video volume 0–100; 0 means muted (default). */
  youtubeVolume: number;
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
  syncPreferences(input: {
    musicAssetId: string | null;
    backgroundAssetId: string | null;
    youtubeVideoId: string | null;
    volume: number;
  }): void;
  play(id?: string): void;
  pause(): void;
  toggle(): void;
  setVolume(volume: number): void;
  setYoutubeVolume(volume: number): void;
  cycleLoop(): void;
  toggleShuffle(): void;
  setCurrent(id: string | null): void;
}

/** Client-only ambience state; the catalog and preferences stay in Query. */
export const useAmbienceStore = create<AmbienceState>((set) => ({
  musicAssetId: null,
  backgroundAssetId: null,
  youtubeVideoId: null,
  youtubeVolume: 0,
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
  syncPreferences: (input) =>
    set((state) => ({
      ...state,
      musicAssetId: input.musicAssetId,
      backgroundAssetId: input.backgroundAssetId,
      youtubeVideoId: input.youtubeVideoId,
      volume: input.volume,
      // A refetch must not undo next/previous; only a changed saved track resets.
      currentId: input.musicAssetId !== state.musicAssetId ? input.musicAssetId : state.currentId,
    })),
  play: (id) => set((state) => ({ currentId: id ?? state.currentId, isPlaying: true })),
  pause: () => set({ isPlaying: false }),
  toggle: () => set((state) => ({ isPlaying: !state.isPlaying })),
  setVolume: (volume) => set({ volume }),
  setYoutubeVolume: (volume) => set({ youtubeVolume: volume }),
  cycleLoop: () =>
    set((state) => ({ loop: state.loop === 'off' ? 'all' : state.loop === 'all' ? 'one' : 'off' })),
  toggleShuffle: () => set((state) => ({ shuffle: !state.shuffle })),
  setCurrent: (currentId) => set({ currentId }),
}));
