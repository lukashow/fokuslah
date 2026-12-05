'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { normalizeYoutubeVideoId } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { usePreferencesQuery, useUpdatePreferencesMutation } from '@/features/users';
import { useMediaAssetsQuery } from './api/catalog';
import { useAmbienceStore } from './stores/ambience';

const LOOP_LABEL = { off: 'loopOff', all: 'loopAll', one: 'loopOne' } as const;

/** Single root audio element and the session/dashboard backdrop (FR-TLS-17/19). */
export function AmbienceProvider({ children }: { children: ReactNode }) {
  const assets = useMediaAssetsQuery();
  const preferences = usePreferencesQuery();
  const audio = useRef<HTMLAudioElement>(null);
  const store = useAmbienceStore();
  const syncPreferences = useAmbienceStore((state) => state.syncPreferences);
  const updatePreferences = useUpdatePreferencesMutation();
  const t = useTranslations('ambience.player');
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

      {track ? (
        <div
          data-testid="ambience-player"
          className="fixed bottom-4 right-4 z-30 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-lg border border-white/80 bg-white/95 px-3 py-2 shadow-lg backdrop-blur dark:border-white/10 dark:bg-[#1d1e24]/95"
        >
          <button
            type="button"
            aria-label={t('previous')}
            onClick={() => move(-1)}
            className="grid size-8 place-items-center rounded-control hover:bg-black/5 dark:hover:bg-white/10"
          >
            <Icon name="arrow-left" className="size-4" />
          </button>
          <button
            type="button"
            aria-label={store.isPlaying ? t('pause') : t('play')}
            onClick={() => store.toggle()}
            className="grid size-9 place-items-center rounded-control bg-ink text-white dark:bg-white dark:text-ink"
          >
            <Icon name={store.isPlaying ? 'player-pause' : 'player-play'} className="size-4" />
          </button>
          <button
            type="button"
            aria-label={t('next')}
            onClick={() => move(1)}
            className="grid size-8 place-items-center rounded-control hover:bg-black/5 dark:hover:bg-white/10"
          >
            <Icon name="player-track-next" className="size-4" />
          </button>
          <div className="min-w-0 px-1">
            <p className="max-w-40 truncate text-xs font-medium">{track.title}</p>
            <p className="text-[10px] text-muted-foreground">{t(LOOP_LABEL[store.loop])}</p>
          </div>
          <button
            type="button"
            aria-label={t('loop')}
            aria-pressed={store.loop !== 'off'}
            onClick={() => store.cycleLoop()}
            className="rounded-control px-1.5 py-1 text-[10px] font-medium uppercase text-muted-foreground hover:bg-black/5 dark:hover:bg-white/10"
          >
            {store.loop === 'off' ? t('loopOffShort') : store.loop === 'one' ? '1' : '∞'}
          </button>
          <button
            type="button"
            aria-label={t('shuffle')}
            aria-pressed={store.shuffle}
            onClick={() => store.toggleShuffle()}
            className="rounded-control px-1.5 py-1 text-[10px] font-medium uppercase text-muted-foreground hover:bg-black/5 dark:hover:bg-white/10"
          >
            {t('shuffleShort')}
          </button>
          <label className="flex items-center gap-1">
            <span className="sr-only">{t('volume')}</span>
            <Icon name={store.streamVolume === 0 ? 'volume-off' : 'volume'} className="size-4" />
            <input
              type="range"
              min={0}
              max={100}
              value={store.streamVolume}
              aria-label={t('volume')}
              onChange={(event) => store.setStreamVolume(Number(event.target.value))}
              onPointerUp={() =>
                updatePreferences.mutate({ ambience: { streamVolume: store.streamVolume } })
              }
              onKeyUp={() =>
                updatePreferences.mutate({ ambience: { streamVolume: store.streamVolume } })
              }
              className="w-16 accent-current"
            />
          </label>
        </div>
      ) : null}
    </>
  );
}
