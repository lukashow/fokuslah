'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { normalizeYoutubeVideoId } from '@fokuslah/shared';
import { usePreferencesQuery } from '@/features/users';
import { useMediaAssetsQuery } from './api/catalog';
import { useAmbienceStore } from './stores/ambience';

/** Single root audio element and the session/dashboard backdrop (FR-TLS-17/19). */
export function AmbienceProvider({ children }: { children: ReactNode }) {
  const assets = useMediaAssetsQuery();
  const preferences = usePreferencesQuery();
  const audio = useRef<HTMLAudioElement>(null);
  const store = useAmbienceStore();
  const syncPreferences = useAmbienceStore((state) => state.syncPreferences);
  useEffect(() => {
    if (!preferences.data) return;
    const ambience = preferences.data.ambience;
    // Legacy rows may still hold a raw URL; the player always uses the id.
    const videoId = ambience.backgroundYoutubeUrl
      ? normalizeYoutubeVideoId(ambience.backgroundYoutubeUrl)
      : null;
    syncPreferences({
      musicAssetId: ambience.musicAssetId,
      backgroundAssetId: ambience.backgroundAssetId,
      youtubeVideoId: videoId,
      backgroundScene: ambience.backgroundScene,
      backgroundSettings: ambience.backgroundSettings,
      volume: ambience.musicVolume,
      streamVolume: ambience.streamVolume ?? 50,
    });
  }, [preferences.data, syncPreferences]);

  const music = (assets.data ?? []).filter((asset) => asset.kind === 'MUSIC');
  const track = music.find((asset) => asset.id === (store.currentId ?? store.musicAssetId)) ?? null;

  useEffect(() => {
    const element = audio.current;
    if (!element) return;
    element.volume = store.streamVolume / 100;
  }, [store.streamVolume]);

  useEffect(() => {
    const element = audio.current;
    if (!element) return;
    if (store.isPlaying && track) {
      void element.play().catch(() => store.pause());
    } else {
      element.pause();
      // A stale "playing" flag with no playable track must not keep ambience muted.
      if (store.isPlaying) store.pause();
    }
  }, [store.isPlaying, track, store.pause]);

  const move = (delta: number) => {
    if (music.length === 0) return;
    const index = Math.max(
      0,
      music.findIndex((asset) => asset.id === (store.currentId ?? store.musicAssetId)),
    );
    const next = store.shuffle
      ? music[Math.floor(Math.random() * music.length)]
      : music[(index + delta + music.length) % music.length];
    if (next) store.setCurrent(next.id);
  };

  const ended = () => {
    const element = audio.current;
    if (!element) return;
    if (music.length <= 1) {
      if (store.loop === 'all' || store.shuffle) {
        element.currentTime = 0;
        void element.play().catch(() => store.pause());
      } else {
        store.pause();
      }
      return;
    }
    if (store.loop === 'off' && !store.shuffle) {
      const last = music[music.length - 1];
      if ((store.currentId ?? store.musicAssetId) === last?.id) {
        store.pause();
        return;
      }
    }
    move(1);
  };

  return (
    <>
      <div className="relative z-10">{children}</div>

      <audio
        ref={audio}
        data-testid="ambience-audio"
        src={track?.url}
        loop={store.loop === 'one'}
        preload="metadata"
        onEnded={ended}
      />
    </>
  );
}
