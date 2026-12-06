'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { normalizeYoutubeVideoId } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { PillButton, Surface, SkeletonRows } from '@/components/design';
import { SettingsSection } from '@/components/layout/settings-section';
import { usePreferencesQuery, useUpdatePreferencesMutation } from '@/features/users';
import { useMediaAssetsQuery } from '../api/catalog';
import {
  DEFAULT_BACKGROUND_SETTINGS,
  useAmbienceStore,
  type BackgroundSettings,
} from '../stores/ambience';
import { AmbiencePlayer } from './ambience-player';
import { CanyonAmbience } from './canyon-ambience';
import { FireplaceAmbience } from './fireplace-ambience';
import { FocusSceneBackdrop } from './scene-backdrop';

export function AmbienceSettings() {
  const t = useTranslations('ambience');
  const assets = useMediaAssetsQuery();
  const preferences = usePreferencesQuery();
  const update = useUpdatePreferencesMutation();
  const store = useAmbienceStore();
  const [youtube, setYoutube] = useState('');
  const [invalidYoutube, setInvalidYoutube] = useState(false);
  const [editingYoutube, setEditingYoutube] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [adjustments, setAdjustments] = useState<BackgroundSettings>(DEFAULT_BACKGROUND_SETTINGS);

  useEffect(() => {
    if (loaded || !preferences.data) return;
    const ambience = preferences.data.ambience;
    setLoaded(true);
    setYoutube(
      ambience.backgroundYoutubeUrl
        ? (normalizeYoutubeVideoId(ambience.backgroundYoutubeUrl) ?? '')
        : '',
    );
    setAdjustments(ambience.backgroundSettings ?? DEFAULT_BACKGROUND_SETTINGS);
    store.setSelection({
      musicAssetId: ambience.musicAssetId,
      backgroundAssetId: ambience.backgroundAssetId,
      youtubeVideoId: ambience.backgroundYoutubeUrl
        ? normalizeYoutubeVideoId(ambience.backgroundYoutubeUrl)
        : null,
      backgroundScene: ambience.backgroundScene,
    });
    store.setStreamVolume(ambience.streamVolume ?? 50);
    store.setBackgroundSettings(ambience.backgroundSettings ?? DEFAULT_BACKGROUND_SETTINGS);
  }, [loaded, preferences.data, store]);

  const music = (assets.data ?? []).filter((asset) => asset.kind === 'MUSIC');
  const backgrounds = (assets.data ?? []).filter(
    (asset) => asset.kind === 'BACKGROUND_IMAGE' || asset.kind === 'BACKGROUND_VIDEO',
  );
  const selectedBackground = backgrounds.find((asset) => asset.id === store.backgroundAssetId);
  const save = (ambience: Parameters<typeof update.mutate>[0]['ambience']) =>
    update.mutate({ ambience });

  const chooseMusic = (id: string | null) => {
    store.setSelection({ musicAssetId: id });
    if (!id) store.pause();
    save({ musicAssetId: id });
  };

  const youtubeSelected = store.backgroundScene === 'YOUTUBE';

  const chooseBackground = (id: string | null) => {
    // Keep the saved YouTube link so switching back to it restores the video.
    store.setSelection({ backgroundAssetId: id, backgroundScene: 'NONE' });
    setInvalidYoutube(false);
    save({ backgroundAssetId: id, backgroundScene: 'NONE' });
  };

  const chooseCanyon = () => {
    store.setSelection({ backgroundAssetId: null, backgroundScene: 'CANYON' });
    setInvalidYoutube(false);
    save({ backgroundAssetId: null, backgroundScene: 'CANYON' });
  };

  const chooseFireplace = () => {
    store.setSelection({ backgroundAssetId: null, backgroundScene: 'FIREPLACE' });
    setInvalidYoutube(false);
    save({ backgroundAssetId: null, backgroundScene: 'FIREPLACE' });
  };

  const chooseYoutube = () => {
    store.setSelection({ backgroundAssetId: null, backgroundScene: 'YOUTUBE' });
    setYoutube(store.youtubeVideoId ?? '');
    setInvalidYoutube(false);
    setEditingYoutube(!store.youtubeVideoId);
    save({ backgroundAssetId: null, backgroundScene: 'YOUTUBE' });
  };

  const applyYoutube = () => {
    const id = normalizeYoutubeVideoId(youtube);
    if (!id) {
      setInvalidYoutube(true);
      return;
    }
    setInvalidYoutube(false);
    setEditingYoutube(false);
    store.setSelection({ youtubeVideoId: id, backgroundAssetId: null, backgroundScene: 'YOUTUBE' });
    save({ backgroundYoutubeUrl: id, backgroundAssetId: null, backgroundScene: 'YOUTUBE' });
  };

  const clearYoutube = () => {
    setYoutube('');
    setInvalidYoutube(false);
    setEditingYoutube(true);
    store.setSelection({ youtubeVideoId: null, backgroundScene: 'YOUTUBE' });
    save({ backgroundYoutubeUrl: null, backgroundScene: 'YOUTUBE' });
  };

  const applyAdjustment = (key: keyof BackgroundSettings, value: number) => {
    setAdjustments((current) => ({ ...current, [key]: value }));
    store.setBackgroundSettings({ [key]: value });
  };

  const saveAdjustments = () => save({ backgroundSettings: adjustments });

  const resetAdjustments = () => {
    setAdjustments(DEFAULT_BACKGROUND_SETTINGS);
    store.setBackgroundSettings(DEFAULT_BACKGROUND_SETTINGS);
    save({ backgroundSettings: DEFAULT_BACKGROUND_SETTINGS });
  };

  const adjustmentControls = [
    { key: 'brightness' as const, label: t('background.brightness'), min: 50, max: 150, unit: '%' },
    { key: 'contrast' as const, label: t('background.contrast'), min: 50, max: 150, unit: '%' },
    { key: 'saturation' as const, label: t('background.saturation'), min: 0, max: 200, unit: '%' },
    {
      key: 'temperature' as const,
      label: t('background.temperature'),
      min: -100,
      max: 100,
      unit: '',
    },
    { key: 'blur' as const, label: t('background.blur'), min: 0, max: 20, unit: 'px' },
  ];

  return (
    <SettingsSection title={t('title')} description={t('body')}>
      {assets.isLoading || preferences.isLoading ? (
        <div role="status" aria-label={t('loading')}>
          <SkeletonRows count={3} />
          <span className="sr-only">{t('loading')}</span>
        </div>
      ) : null}
      {assets.isError || preferences.isError || update.isError ? (
        <Surface role="alert" className="text-sm text-red-600 dark:text-red-400">
          {t('error')}
        </Surface>
      ) : null}

      <Surface className="flex flex-col gap-4">
        <div>
          <h2 className="text-lg font-medium tracking-tight">{t('music.title')}</h2>
          <p className="text-xs text-muted-foreground">{t('music.body')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <PillButton
            size="sm"
            variant={store.musicAssetId === null ? 'primary' : 'outline'}
            onClick={() => chooseMusic(null)}
          >
            {t('music.none')}
          </PillButton>
          {music.map((asset) => {
            const current = store.currentId === asset.id || store.musicAssetId === asset.id;
            return (
              <div key={asset.id} className="flex items-center gap-1">
                <PillButton
                  size="sm"
                  variant={store.musicAssetId === asset.id ? 'primary' : 'outline'}
                  onClick={() => chooseMusic(asset.id)}
                >
                  {asset.title}
                </PillButton>
                <button
                  type="button"
                  aria-label={
                    current && store.isPlaying
                      ? t('music.pause')
                      : t('music.play', { title: asset.title })
                  }
                  onClick={() =>
                    current && store.isPlaying ? store.pause() : store.play(asset.id)
                  }
                  className="grid size-8 place-items-center rounded-control border border-black/10 dark:border-white/15"
                >
                  <Icon
                    name={current && store.isPlaying ? 'player-pause' : 'player-play'}
                    className="size-3.5"
                  />
                </button>
              </div>
            );
          })}
        </div>
        <AmbiencePlayer />
      </Surface>

      <Surface className="flex flex-col gap-4">
        <div>
          <h2 className="text-lg font-medium tracking-tight">{t('background.title')}</h2>
          <p className="text-xs text-muted-foreground">{t('background.body')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => chooseBackground(null)}
            aria-pressed={store.backgroundScene === 'NONE' && !store.backgroundAssetId}
            className={`flex aspect-video w-32 flex-col items-center justify-center gap-1 rounded-lg text-left text-xs transition ${
              store.backgroundScene === 'NONE' && !store.backgroundAssetId
                ? 'border-2 border-dotted border-ink dark:border-white'
                : 'border-2 border-dotted border-black/25 hover:border-ink/50 dark:border-white/30 dark:hover:border-white/50'
            }`}
          >
            <span className="font-medium">{t('background.none')}</span>
          </button>
          <button
            type="button"
            onClick={chooseYoutube}
            aria-pressed={youtubeSelected}
            className={`flex aspect-video w-32 flex-col items-center justify-center gap-1.5 rounded-lg border-2 text-xs transition ${
              youtubeSelected
                ? 'border-ink dark:border-white'
                : 'border-transparent bg-black/5 dark:bg-white/5'
            }`}
          >
            <Icon name="player-play" className="size-6" />
            <span className="font-medium">{t('background.youtube')}</span>
          </button>
          <button
            type="button"
            onClick={chooseFireplace}
            aria-pressed={store.backgroundScene === 'FIREPLACE'}
            className={`relative aspect-video w-32 overflow-hidden rounded-lg border-2 text-left ${
              store.backgroundScene === 'FIREPLACE'
                ? 'border-ink dark:border-white'
                : 'border-transparent'
            }`}
          >
            <FireplaceAmbience />
            <span className="absolute inset-x-0 bottom-0 bg-black/45 px-2 py-1 text-[10px] font-medium text-white">
              {t('background.fireplace')}
            </span>
          </button>
          <button
            type="button"
            onClick={chooseCanyon}
            aria-pressed={store.backgroundScene === 'CANYON'}
            className={`relative aspect-video w-32 overflow-hidden rounded-lg border-2 text-left ${
              store.backgroundScene === 'CANYON'
                ? 'border-ink dark:border-white'
                : 'border-transparent'
            }`}
          >
            <CanyonAmbience />
            <span className="absolute inset-x-0 bottom-0 bg-black/45 px-2 py-1 text-[10px] font-medium text-white">
              {t('background.canyon')}
            </span>
          </button>
          {backgrounds.map((asset) => (
            <button
              key={asset.id}
              type="button"
              onClick={() => chooseBackground(asset.id)}
              aria-pressed={store.backgroundAssetId === asset.id}
              className={`aspect-video w-32 overflow-hidden rounded-lg border-2 text-left ${
                store.backgroundAssetId === asset.id
                  ? 'border-ink dark:border-white'
                  : 'border-transparent'
              }`}
            >
              {asset.kind === 'BACKGROUND_IMAGE' ? (
                <img src={asset.url} alt="" className="size-full object-cover" />
              ) : (
                <span className="grid size-full place-items-center bg-black/5 text-xs">
                  {t('background.video')}
                </span>
              )}
            </button>
          ))}
        </div>

        {youtubeSelected ? (
          <div className="grid gap-2 border-t border-black/5 pt-4 dark:border-white/10">
            <div>
              <h3 className="text-sm font-medium">{t('background.youtubeTitle')}</h3>
              <p className="text-xs text-muted-foreground">{t('background.youtubeBody')}</p>
            </div>
            {store.youtubeVideoId && !editingYoutube ? (
              <div className="flex items-center justify-between gap-2 rounded-control border border-border bg-muted/40 px-3 py-2">
                <span className="flex min-w-0 items-center gap-2">
                  <Icon name="player-play" className="size-4 shrink-0" />
                  <span className="truncate font-mono text-xs">{store.youtubeVideoId}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setYoutube(store.youtubeVideoId ?? '');
                    setInvalidYoutube(false);
                    setEditingYoutube(true);
                  }}
                  aria-label={t('background.editYoutube')}
                  className="grid size-8 shrink-0 place-items-center rounded-control hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <Icon name="pencil" className="size-4" />
                </button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start gap-2">
                  <input
                    value={youtube}
                    onChange={(event) => {
                      setYoutube(event.target.value);
                      setInvalidYoutube(false);
                    }}
                    placeholder={t('background.youtubePlaceholder')}
                    aria-invalid={invalidYoutube}
                    aria-label={t('background.youtubeTitle')}
                    className="min-w-0 flex-1 rounded-control border border-black/10 bg-white/80 px-3 py-2 text-sm dark:border-white/15 dark:bg-white/5"
                  />
                  <PillButton size="sm" onClick={applyYoutube}>
                    {t('background.apply')}
                  </PillButton>
                  {store.youtubeVideoId ? (
                    <PillButton size="sm" variant="ghost" onClick={clearYoutube}>
                      {t('background.clear')}
                    </PillButton>
                  ) : null}
                </div>
                {invalidYoutube ? (
                  <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                    {t('background.invalid')}
                  </p>
                ) : null}
              </>
            )}
            {selectedBackground ? (
              <p className="text-xs text-muted-foreground">
                {t('background.selected', { title: selectedBackground.title })}
              </p>
            ) : null}
          </div>
        ) : null}
      </Surface>

      <Surface className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-medium tracking-tight">
              {t('background.adjustmentsTitle')}
            </h2>
            <p className="text-xs text-muted-foreground">{t('background.adjustmentsBody')}</p>
          </div>
          <PillButton size="sm" variant="ghost" onClick={resetAdjustments}>
            {t('background.resetAdjustments')}
          </PillButton>
        </div>
        <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-border">
          <FocusSceneBackdrop />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {adjustmentControls.map((control) => (
            <label key={control.key} className="flex flex-col gap-1 text-sm">
              <span className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">{control.label}</span>
                <span className="font-mono text-xs tabular-nums">
                  {adjustments[control.key]}
                  {control.unit}
                </span>
              </span>
              <input
                type="range"
                min={control.min}
                max={control.max}
                step={1}
                value={adjustments[control.key]}
                aria-label={control.label}
                onChange={(event) => applyAdjustment(control.key, Number(event.target.value))}
                onPointerUp={saveAdjustments}
                onKeyUp={saveAdjustments}
                className="w-full accent-current"
              />
            </label>
          ))}
        </div>
      </Surface>

      <Surface className="flex flex-col gap-2">
        <h2 className="text-lg font-medium tracking-tight">{t('attributions.title')}</h2>
        <p className="text-xs text-muted-foreground">{t('attributions.body')}</p>
        <ul className="grid gap-1 text-xs text-muted-foreground">
          {(assets.data ?? []).map((asset) => (
            <li key={asset.id}>
              <strong className="font-medium text-ink dark:text-white">{asset.title}</strong>{' '}
              {t('attributions.license', {
                license: asset.license,
                attribution: asset.attribution ?? t('attributions.noAttribution'),
              })}
            </li>
          ))}
        </ul>
      </Surface>
    </SettingsSection>
  );
}
