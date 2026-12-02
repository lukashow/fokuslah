'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import { usePreferencesQuery } from '@/features/users';
import { usePathname } from '@/i18n/navigation';
import { useMediaAssetsQuery } from './api/catalog';
import { useAmbienceStore } from './stores/ambience';

const YOUTUBE_EMBED = 'https://www.youtube-nocookie.com/embed';
const LOOP_LABEL = { off: 'loopOff', all: 'loopAll', one: 'loopOne' } as const;

/** Single root audio element and the session/dashboard backdrop (FR-TLS-17/19). */
export function AmbienceProvider({ children }: { children: ReactNode }) {
  const assets = useMediaAssetsQuery();
  const preferences = usePreferencesQuery();
  const pathname = usePathname();
  const audio = useRef<HTMLAudioElement>(null);
  const selected = useRef(false);
  const store = useAmbienceStore();
  const t = useTranslations('ambience.player');
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (selected.current || !preferences.data) return;
    selected.current = true;
    const ambience = preferences.data.ambience;
    store.setSelection({
      musicAssetId: ambience.musicAssetId,
      backgroundAssetId: ambience.backgroundAssetId,
      youtubeVideoId: ambience.backgroundYoutubeUrl,
    });
    store.setVolume(ambience.musicVolume);
  }, [preferences.data, store]);

  const music = (assets.data ?? []).filter((asset) => asset.kind === 'MUSIC');
  const track = music.find((asset) => asset.id === (store.currentId ?? store.musicAssetId)) ?? null;
  const background = (assets.data ?? []).find(
    (asset) =>
      asset.id === store.backgroundAssetId &&
      (asset.kind === 'BACKGROUND_IMAGE' || asset.kind === 'BACKGROUND_VIDEO'),
  );

  useEffect(() => {
    const element = audio.current;
    if (!element) return;
    element.volume = store.volume / 100;
  }, [store.volume]);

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
    if (music.length <= 1) {
      if (store.loop === 'one') return;
      store.pause();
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

  const inAmbienceRoute = pathname.includes('/focus/session') || pathname.endsWith('/dashboard');

  return (
    <>
      {inAmbienceRoute && (background || store.youtubeVideoId) ? (
        <div
          aria-hidden="true"
          data-testid="ambience-background"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden opacity-60"
        >
          {store.youtubeVideoId ? (
            reducedMotion ? (
              <div className="size-full bg-gradient-to-b from-slate-500 to-slate-900" />
            ) : (
              <iframe
                title=""
                src={`${YOUTUBE_EMBED}/${store.youtubeVideoId}?autoplay=1&mute=1&loop=1&playlist=${store.youtubeVideoId}&controls=0&modestbranding=1&playsinline=1&rel=0`}
                allow="autoplay; encrypted-media"
                className="absolute left-1/2 top-1/2 h-[56.25vw] min-h-full w-[177.78vh] min-w-full -translate-x-1/2 -translate-y-1/2 border-0"
              />
            )
          ) : background?.kind === 'BACKGROUND_VIDEO' ? (
            reducedMotion ? (
              <div className="size-full bg-gradient-to-b from-slate-500 to-slate-900" />
            ) : (
              <video
                src={background.url}
                autoPlay
                muted
                loop
                playsInline
                className="size-full object-cover"
              />
            )
          ) : (
            <img src={background?.url} alt="" className="size-full object-cover" />
          )}
        </div>
      ) : null}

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
          className="fixed bottom-4 right-4 z-30 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-control border border-white/80 bg-white/95 px-3 py-2 shadow-lg backdrop-blur dark:border-white/10 dark:bg-[#1d1e24]/95"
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
            <Icon name={store.volume === 0 ? 'volume-off' : 'volume'} className="size-4" />
            <input
              type="range"
              min={0}
              max={100}
              value={store.volume}
              aria-label={t('volume')}
              onChange={(event) => store.setVolume(Number(event.target.value))}
              className="w-16 accent-current"
            />
          </label>
        </div>
      ) : null}
    </>
  );
}
