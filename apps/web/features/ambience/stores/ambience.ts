'use client';

import { create } from 'zustand';
import type { UserPreferences } from '@fokuslah/schemas';

export type LoopMode = 'off' | 'all' | 'one';
export type BackgroundScene = UserPreferences['ambience']['backgroundScene'];
export type BackgroundSettings = UserPreferences['ambience']['backgroundSettings'];

export const DEFAULT_BACKGROUND_SETTINGS: BackgroundSettings = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  temperature: 0,
  blur: 0,
};

interface AmbienceState {
  musicAssetId: string | null;
  backgroundAssetId: string | null;
  youtubeVideoId: string | null;
  backgroundScene: BackgroundScene;
  backgroundSettings: BackgroundSettings;
  /** YouTube ambience video volume 0–100; 0 means muted (default). */
  youtubeVolume: number;
  /** Streaming radio volume 0–100; separate from the YouTube video volume. */
  streamVolume: number;
  currentId: string | null;
  isPlaying: boolean;
  volume: number;
  loop: LoopMode;
  shuffle: boolean;
  setSelection(input: {
    musicAssetId?: string | null;
    backgroundAssetId?: string | null;
    youtubeVideoId?: string | null;
    backgroundScene?: BackgroundScene;
  }): void;
  setBackgroundSettings(patch: Partial<BackgroundSettings>): void;
  syncPreferences(input: {
    musicAssetId: string | null;
    backgroundAssetId: string | null;
    youtubeVideoId: string | null;
    backgroundScene: BackgroundScene;
    backgroundSettings: BackgroundSettings;
    volume: number;
    streamVolume: number;
  }): void;
  play(id?: string): void;
  pause(): void;
  toggle(): void;
  setVolume(volume: number): void;
  setYoutubeVolume(volume: number): void;
  setStreamVolume(volume: number): void;
  cycleLoop(): void;
  toggleShuffle(): void;
  setCurrent(id: string | null): void;
}

/** Client-only ambience state; the catalog and preferences stay in Query. */
export const useAmbienceStore = create<AmbienceState>((set) => ({
  musicAssetId: null,
  backgroundAssetId: null,
  youtubeVideoId: null,
  backgroundScene: 'NONE',
  backgroundSettings: DEFAULT_BACKGROUND_SETTINGS,
  youtubeVolume: 0,
  streamVolume: 50,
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
  setBackgroundSettings: (patch) =>
    set((state) => ({
      ...state,
      backgroundSettings: { ...state.backgroundSettings, ...patch },
    })),
  syncPreferences: (input) =>
    set((state) => ({
      ...state,
      musicAssetId: input.musicAssetId,
      backgroundAssetId: input.backgroundAssetId,
      youtubeVideoId: input.youtubeVideoId,
      backgroundScene: input.backgroundScene,
      backgroundSettings: input.backgroundSettings,
      volume: input.volume,
      streamVolume: input.streamVolume,
      // A refetch must not undo next/previous; only a changed saved track resets.
      currentId: input.musicAssetId !== state.musicAssetId ? input.musicAssetId : state.currentId,
    })),
  play: (id) => set((state) => ({ currentId: id ?? state.currentId, isPlaying: true })),
  pause: () => set({ isPlaying: false }),
  toggle: () => set((state) => ({ isPlaying: !state.isPlaying })),
  setVolume: (volume) => set({ volume }),
  setYoutubeVolume: (volume) => set({ youtubeVolume: volume }),
  setStreamVolume: (volume) => set({ streamVolume: volume }),
  cycleLoop: () =>
    set((state) => ({ loop: state.loop === 'off' ? 'all' : state.loop === 'all' ? 'one' : 'off' })),
  toggleShuffle: () => set((state) => ({ shuffle: !state.shuffle })),
  setCurrent: (currentId) => set({ currentId }),
}));
