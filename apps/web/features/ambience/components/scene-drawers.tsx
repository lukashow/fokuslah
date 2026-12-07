'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Icon, Input } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';
import { normalizeYoutubeVideoId } from '@fokuslah/shared';
import { useAmbienceStore } from '@/features/ambience/stores/ambience';
import { useMediaAssetsQuery } from '@/features/ambience/api/catalog';
import { useUpdatePreferencesMutation } from '@/features/users';
import { AmbiencePlayer } from './ambience-player';
import { CanyonAmbience } from './canyon-ambience';
import { FireplaceAmbience } from './fireplace-ambience';

/** Shared header of a stacked HUD drawer. */
export function SceneDrawerHeader({ title }: { title: string }) {
  return <h2 className="pr-8 text-sm font-semibold">{title}</h2>;
}

/**
 * Soundscapes drawer of the focus HUD: with no licensed music catalog, the
 * soundscape is the YouTube ambience video itself (BR-TLS-06). When a video
 * is set, this drawer controls its volume (muted by default); otherwise it
 * explains where to set one up.
 */
export function SceneMusicDrawer() {
  const t = useTranslations('ambience.player');
  const tScene = useTranslations('ambience.scene');
  const store = useAmbienceStore();
  const update = useUpdatePreferencesMutation();
  const assets = useMediaAssetsQuery();
  const hasVideo = Boolean(store.youtubeVideoId);
  const hasStream = (assets.data ?? []).some(
    (asset) => asset.kind === 'MUSIC' && asset.source === 'STREAM',
  );

  // Only actual playback mutes the video; a merely selected/paused track must
  // leave the YouTube volume available.
  const separateMusicPlaying = store.isPlaying;

  return (
    <div className="flex flex-col gap-2 p-4">
      <SceneDrawerHeader title={t('drawerTitle')} />
      <AmbiencePlayer />
      {hasVideo ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3 rounded-lg bg-black/[0.03] p-3.5 dark:bg-white/5">
            <span
              aria-hidden="true"
              className="grid size-8 shrink-0 place-items-center rounded-lg bg-ink text-white dark:bg-white dark:text-ink"
            >
              <Icon name={store.youtubeVolume > 0 ? 'volume' : 'volume-off'} className="size-4" />
            </span>
            <label className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="text-xs font-semibold">{t('youtubeVolume')}</span>
              <input
                type="range"
                min={0}
                max={100}
                value={separateMusicPlaying ? 0 : store.youtubeVolume}
                aria-label={t('youtubeVolume')}
                disabled={separateMusicPlaying}
                onChange={(event) => store.setYoutubeVolume(Number(event.target.value))}
                className="w-full accent-current disabled:opacity-50"
              />
            </label>
            <span className="text-xs font-semibold tabular-nums text-muted-foreground">
              {separateMusicPlaying ? 0 : store.youtubeVolume}
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground">{t('youtubeVolumeHint')}</p>
        </div>
      ) : null}
      {hasStream ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3 rounded-lg bg-black/[0.03] p-3.5 dark:bg-white/5">
            <span
              aria-hidden="true"
              className="grid size-8 shrink-0 place-items-center rounded-lg bg-sky text-ink"
            >
              <Icon name="radio" className="size-4" />
            </span>
            <label className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="text-xs font-semibold">{t('streamVolume')}</span>
              <input
                type="range"
                min={0}
                max={100}
                value={store.streamVolume}
                aria-label={t('streamVolume')}
                onChange={(event) => store.setStreamVolume(Number(event.target.value))}
                onPointerUp={() =>
                  update.mutate({ ambience: { streamVolume: store.streamVolume } })
                }
                onKeyUp={() => update.mutate({ ambience: { streamVolume: store.streamVolume } })}
                className="w-full accent-current"
              />
            </label>
            <span className="text-xs font-semibold tabular-nums text-muted-foreground">
              {store.streamVolume}
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground">{t('streamVolumeHint')}</p>
        </div>
      ) : null}
      {!hasVideo && !hasStream ? (
        <p className="text-xs text-muted-foreground">{tScene('noVideo')}</p>
      ) : null}
    </div>
  );
}

/**
 * Background drawer of the focus HUD (WEB_DEMO scenes widget): switch the
 * scene background between none, a built-in image/video, and a YouTube video.
 * The YouTube link is applied through the preferences mutation so the id is
 * persisted like in ambience settings (BR-TLS-06, FR-TLS-20).
 */
export function SceneBackgroundDrawer() {
  const t = useTranslations('ambience.scene');
  const tBackground = useTranslations('ambience.background');
  const store = useAmbienceStore();
  const assets = useMediaAssetsQuery();
  const update = useUpdatePreferencesMutation();
  const [youtube, setYoutube] = useState(store.youtubeVideoId ?? '');
  const [invalid, setInvalid] = useState(false);
  const [editingYoutube, setEditingYoutube] = useState(false);
  const backgrounds = (assets.data ?? []).filter(
    (asset) => asset.kind === 'BACKGROUND_IMAGE' || asset.kind === 'BACKGROUND_VIDEO',
  );
  const youtubeSelected = store.backgroundScene === 'YOUTUBE';

  useEffect(() => {
    setYoutube(store.youtubeVideoId ?? '');
  }, [store.youtubeVideoId]);

  const choose = (id: string | null) => {
    // Keep the saved YouTube link so the YouTube scene can restore it.
    store.setSelection({ backgroundAssetId: id, backgroundScene: 'NONE' });
    update.mutate({ ambience: { backgroundAssetId: id, backgroundScene: 'NONE' } });
  };

  const chooseCanyon = () => {
    store.setSelection({ backgroundAssetId: null, backgroundScene: 'CANYON' });
    update.mutate({ ambience: { backgroundAssetId: null, backgroundScene: 'CANYON' } });
  };

  const chooseFireplace = () => {
    store.setSelection({ backgroundAssetId: null, backgroundScene: 'FIREPLACE' });
    update.mutate({ ambience: { backgroundAssetId: null, backgroundScene: 'FIREPLACE' } });
  };

  const alternatives = [
    ...(!store.backgroundAssetId && store.backgroundScene === 'NONE' ? [] : [() => choose(null)]),
    ...(store.backgroundScene === 'CANYON' ? [] : [chooseCanyon]),
    ...(store.backgroundScene === 'FIREPLACE' ? [] : [chooseFireplace]),
    ...backgrounds
      .filter((asset) => asset.source === 'STATIC' && asset.id !== store.backgroundAssetId)
      .map((asset) => () => choose(asset.id)),
  ];

  const chooseYoutube = () => {
    store.setSelection({ backgroundAssetId: null, backgroundScene: 'YOUTUBE' });
    setEditingYoutube(!store.youtubeVideoId);
    update.mutate({ ambience: { backgroundAssetId: null, backgroundScene: 'YOUTUBE' } });
  };

  const applyYoutube = () => {
    const id = normalizeYoutubeVideoId(youtube);
    if (!id) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setEditingYoutube(false);
    store.setSelection({ youtubeVideoId: id, backgroundAssetId: null, backgroundScene: 'YOUTUBE' });
    update.mutate({
      ambience: { backgroundYoutubeUrl: id, backgroundAssetId: null, backgroundScene: 'YOUTUBE' },
    });
  };

  const clearYoutube = () => {
    setYoutube('');
    setInvalid(false);
    setEditingYoutube(true);
    store.setSelection({
      backgroundAssetId: null,
      youtubeVideoId: null,
      backgroundScene: 'YOUTUBE',
    });
    update.mutate({
      ambience: { backgroundYoutubeUrl: null, backgroundAssetId: null, backgroundScene: 'YOUTUBE' },
    });
  };

  return (
    <div className="flex flex-col gap-2 p-4">
      <SceneDrawerHeader title={t('drawerTitle')} />
      <button
        type="button"
        disabled={alternatives.length === 0}
        onClick={() => alternatives[Math.floor(Math.random() * alternatives.length)]?.()}
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-black/10 px-3 py-2 text-xs font-semibold hover:bg-black/5 disabled:opacity-50 dark:border-white/15 dark:hover:bg-white/10"
      >
        <Icon name="arrows-shuffle" className="size-4" />
        {t('pickBackground')}
      </button>
      <ul className="flex flex-col gap-1.5">
        <li>
          <button
            type="button"
            onClick={() => choose(null)}
            className={cn(
              'flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left transition',
              !store.backgroundAssetId && store.backgroundScene === 'NONE'
                ? 'bg-ink text-white dark:bg-white dark:text-ink'
                : 'bg-black/[0.03] hover:bg-black/5 dark:bg-white/5 dark:hover:bg-white/10',
            )}
          >
            <span>
              <span className="block text-xs font-semibold">{t('default')}</span>
              <span className="block text-[11px] text-muted-foreground">{t('defaultBody')}</span>
            </span>
            <span
              aria-hidden="true"
              className="size-4 shrink-0 rounded-full border border-black/10 bg-[radial-gradient(circle_at_30%_30%,#D3D5FD,#C6E4F8)]"
            />
          </button>
        </li>
        <li>
          <button
            type="button"
            onClick={chooseYoutube}
            className={cn(
              'flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left transition',
              youtubeSelected
                ? 'bg-ink text-white dark:bg-white dark:text-ink'
                : 'bg-black/[0.03] hover:bg-black/5 dark:bg-white/5 dark:hover:bg-white/10',
            )}
          >
            <span className="min-w-0">
              <span className="block truncate text-xs font-semibold">{t('youtube')}</span>
              <span className="block text-[11px] text-muted-foreground">{t('youtubeBody')}</span>
            </span>
            <Icon name="player-play" className="size-4 shrink-0" />
          </button>
        </li>
        <li>
          <button
            type="button"
            onClick={chooseCanyon}
            className={cn(
              'flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left transition',
              store.backgroundScene === 'CANYON'
                ? 'bg-ink text-white dark:bg-white dark:text-ink'
                : 'bg-black/[0.03] hover:bg-black/5 dark:bg-white/5 dark:hover:bg-white/10',
            )}
          >
            <span className="min-w-0">
              <span className="block truncate text-xs font-semibold">{t('canyon')}</span>
              <span className="block text-[11px] text-muted-foreground">{t('canyonBody')}</span>
            </span>
            <span
              aria-hidden="true"
              className="relative size-8 shrink-0 overflow-hidden rounded-lg border border-black/10"
            >
              <CanyonAmbience />
            </span>
          </button>
        </li>
        <li>
          <button
            type="button"
            onClick={chooseFireplace}
            className={cn(
              'flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left transition',
              store.backgroundScene === 'FIREPLACE'
                ? 'bg-ink text-white dark:bg-white dark:text-ink'
                : 'bg-black/[0.03] hover:bg-black/5 dark:bg-white/5 dark:hover:bg-white/10',
            )}
          >
            <span className="min-w-0">
              <span className="block truncate text-xs font-semibold">{t('fireplace')}</span>
              <span className="block text-[11px] text-muted-foreground">{t('fireplaceBody')}</span>
            </span>
            <span
              aria-hidden="true"
              className="relative size-8 shrink-0 overflow-hidden rounded-lg border border-black/10"
            >
              <FireplaceAmbience />
            </span>
          </button>
        </li>
        {backgrounds.map((asset) => {
          const selected = asset.id === store.backgroundAssetId;
          const isVideo = asset.kind === 'BACKGROUND_VIDEO';
          return (
            <li key={asset.id}>
              <button
                type="button"
                onClick={() => choose(asset.id)}
                className={cn(
                  'flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left transition',
                  selected
                    ? 'bg-ink text-white dark:bg-white dark:text-ink'
                    : 'bg-black/[0.03] hover:bg-black/5 dark:bg-white/5 dark:hover:bg-white/10',
                )}
              >
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold">{asset.title}</span>
                  <span className="block text-[11px] text-muted-foreground">
                    {isVideo ? t('video') : t('image')}
                  </span>
                </span>
                {asset.kind === 'BACKGROUND_IMAGE' ? (
                  <span
                    aria-hidden="true"
                    className="size-8 shrink-0 rounded-lg border border-black/10 bg-cover bg-center"
                    style={{ backgroundImage: `url(${asset.url})` }}
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="grid size-8 shrink-0 place-items-center rounded-lg bg-sky text-ink"
                  >
                    <Icon name="player-play" className="size-3.5" />
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      {youtubeSelected ? (
        <div className="flex flex-col gap-1.5 border-t border-black/5 pt-3 dark:border-white/10">
          {store.youtubeVideoId && !editingYoutube ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-black/10 px-3 py-2 dark:border-white/15">
              <span className="flex min-w-0 items-center gap-2">
                <Icon name="player-play" className="size-4 shrink-0" />
                <span className="truncate font-mono text-xs">{store.youtubeVideoId}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setYoutube(store.youtubeVideoId ?? '');
                  setInvalid(false);
                  setEditingYoutube(true);
                }}
                aria-label={tBackground('editYoutube')}
                className="grid size-8 shrink-0 place-items-center rounded-control hover:bg-black/5 dark:hover:bg-white/10"
              >
                <Icon name="pencil" className="size-4" />
              </button>
            </div>
          ) : (
            <>
              <label className="text-xs font-semibold" htmlFor="scene-youtube">
                {tBackground('youtubeTitle')}
              </label>
              <div className="flex gap-1.5">
                <Input
                  id="scene-youtube"
                  variant="compact"
                  placeholder={tBackground('youtubePlaceholder')}
                  value={youtube}
                  onChange={(event) => setYoutube(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') applyYoutube();
                  }}
                  className={cn('min-w-0 flex-1', invalid && 'border-red-400 focus:border-red-500')}
                />
                <button
                  type="button"
                  onClick={applyYoutube}
                  className="shrink-0 rounded-control bg-ink px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50 dark:bg-white dark:text-ink"
                >
                  {tBackground('apply')}
                </button>
                {store.youtubeVideoId ? (
                  <button
                    type="button"
                    onClick={clearYoutube}
                    className="shrink-0 rounded-control border border-black/10 px-3 py-1.5 text-xs font-medium dark:border-white/15"
                  >
                    {tBackground('clear')}
                  </button>
                ) : null}
              </div>
            </>
          )}
          {invalid ? (
            <p role="alert" className="text-[11px] text-red-600 dark:text-red-400">
              {tBackground('invalid')}
            </p>
          ) : null}
          <p className="text-[11px] text-muted-foreground">{tBackground('youtubeBody')}</p>
        </div>
      ) : null}
    </div>
  );
}

/** Small glass pill used by the HUD. */
export function HudPill({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-card border border-white/80 bg-white/90 px-4 py-2.5 text-ink shadow-[0_8px_30px_rgb(0,0,0,0.03)] backdrop-blur-md dark:border-white/10 dark:bg-[#1d1e24]/90 dark:text-white dark:shadow-xl',
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Icon square used inside HUD pills (matches the bento accents). */
export function HudIconSquare({
  name,
  tone,
  className,
}: {
  name: Parameters<typeof Icon>[0]['name'];
  tone: 'lavender' | 'sky' | 'sage' | 'peach';
  className?: string;
}) {
  const tones = {
    lavender: 'bg-lavender text-ink',
    sky: 'bg-sky text-ink',
    sage: 'bg-sage text-ink',
    peach: 'bg-peach text-ink',
  } as const;
  return (
    <span
      aria-hidden="true"
      className={cn('grid size-8 shrink-0 place-items-center rounded-lg', tones[tone], className)}
    >
      <Icon name={name} className="size-4" />
    </span>
  );
}
