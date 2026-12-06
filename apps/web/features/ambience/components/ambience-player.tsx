'use client';

import { useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';
import { useUpdatePreferencesMutation } from '@/features/users';
import { useMediaAssetsQuery } from '../api/catalog';
import { useAmbienceStore } from '../stores/ambience';

const LOOP_LABEL = { off: 'loopOff', all: 'loopAll', one: 'loopOne' } as const;

/**
 * Compact player for the selected background music. Shown only where music is
 * being edited or listened to: the ambience settings and the active focus
 * session's soundscape drawer. The audio element itself lives in
 * `AmbienceProvider`, so this is pure controls.
 */
export function AmbiencePlayer({ className }: { className?: string }) {
  const t = useTranslations('ambience.player');
  const store = useAmbienceStore();
  const assets = useMediaAssetsQuery();
  const updatePreferences = useUpdatePreferencesMutation();
  const music = (assets.data ?? []).filter((asset) => asset.kind === 'MUSIC');
  const track = music.find((asset) => asset.id === (store.currentId ?? store.musicAssetId)) ?? null;

  if (!track) return null;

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

  const loopIcon = store.loop === 'one' ? 'repeat-once' : 'repeat';

  return (
    <div
      data-testid="ambience-player"
      className={cn(
        'flex max-w-full flex-wrap items-center gap-1.5 rounded-lg border border-black/10 bg-white/80 p-2 dark:border-white/10 dark:bg-white/5',
        className,
      )}
    >
      <button
        type="button"
        aria-label={t('previous')}
        onClick={() => move(-1)}
        className="grid size-8 shrink-0 place-items-center rounded-control hover:bg-black/5 dark:hover:bg-white/10"
      >
        <Icon name="arrow-left" className="size-4" />
      </button>
      <button
        type="button"
        aria-label={store.isPlaying ? t('pause') : t('play')}
        onClick={() => store.toggle()}
        className="grid size-9 shrink-0 place-items-center rounded-control bg-ink text-white dark:bg-white dark:text-ink"
      >
        <Icon name={store.isPlaying ? 'player-pause' : 'player-play'} className="size-4" />
      </button>
      <button
        type="button"
        aria-label={t('next')}
        onClick={() => move(1)}
        className="grid size-8 shrink-0 place-items-center rounded-control hover:bg-black/5 dark:hover:bg-white/10"
      >
        <Icon name="player-track-next" className="size-4" />
      </button>

      <p className="min-w-0 flex-1 basis-24 truncate px-1 text-xs font-medium">{track.title}</p>

      <button
        type="button"
        aria-label={t('loop')}
        aria-pressed={store.loop !== 'off'}
        title={t(LOOP_LABEL[store.loop])}
        onClick={() => store.cycleLoop()}
        className={cn(
          'grid size-8 shrink-0 place-items-center rounded-control transition',
          store.loop === 'off'
            ? 'text-muted-foreground hover:bg-black/5 dark:hover:bg-white/10'
            : 'bg-ink text-white dark:bg-white dark:text-ink',
        )}
      >
        <Icon name={loopIcon} className="size-4" />
      </button>
      <button
        type="button"
        aria-label={t('shuffle')}
        aria-pressed={store.shuffle}
        title={t('shuffle')}
        onClick={() => store.toggleShuffle()}
        className={cn(
          'grid size-8 shrink-0 place-items-center rounded-control transition',
          store.shuffle
            ? 'bg-ink text-white dark:bg-white dark:text-ink'
            : 'text-muted-foreground hover:bg-black/5 dark:hover:bg-white/10',
        )}
      >
        <Icon name="arrows-shuffle" className="size-4" />
      </button>

      <label className="flex min-w-24 flex-1 items-center gap-1.5">
        <span className="sr-only">{t('volume')}</span>
        <Icon
          name={store.streamVolume === 0 ? 'volume-off' : 'volume'}
          className="size-4 shrink-0"
        />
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
          className="w-full min-w-12 accent-current"
        />
      </label>
    </div>
  );
}
