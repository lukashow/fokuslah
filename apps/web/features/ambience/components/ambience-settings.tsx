'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { normalizeYoutubeVideoId } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { Badge, PillButton, Surface, SkeletonRows } from '@/components/design';
import { SettingsSection } from '@/components/layout/settings-section';
import { usePreferencesQuery, useUpdatePreferencesMutation } from '@/features/users';
import { useMediaAssetsQuery } from '../api/catalog';
import { useAmbienceStore } from '../stores/ambience';

export function AmbienceSettings() {
  const t = useTranslations('ambience');
  const assets = useMediaAssetsQuery();
  const preferences = usePreferencesQuery();
  const update = useUpdatePreferencesMutation();
  const store = useAmbienceStore();
  const [youtube, setYoutube] = useState('');
  const [invalidYoutube, setInvalidYoutube] = useState(false);
  const [volume, setVolume] = useState(50);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (loaded || !preferences.data) return;
    const ambience = preferences.data.ambience;
    setLoaded(true);
    setYoutube(
      ambience.backgroundYoutubeUrl
        ? (normalizeYoutubeVideoId(ambience.backgroundYoutubeUrl) ?? '')
        : '',
    );
    setVolume(ambience.musicVolume);
    store.setSelection({
      musicAssetId: ambience.musicAssetId,
      backgroundAssetId: ambience.backgroundAssetId,
      youtubeVideoId: ambience.backgroundYoutubeUrl,
    });
    store.setVolume(ambience.musicVolume);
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

  const chooseBackground = (id: string | null) => {
    store.setSelection({ backgroundAssetId: id, youtubeVideoId: null });
    setYoutube('');
    setInvalidYoutube(false);
    save({ backgroundAssetId: id, backgroundYoutubeUrl: null });
  };

  const applyYoutube = () => {
    const id = normalizeYoutubeVideoId(youtube);
    if (!id) {
      setInvalidYoutube(true);
      return;
    }
    setInvalidYoutube(false);
    store.setSelection({ youtubeVideoId: id, backgroundAssetId: null });
    save({ backgroundYoutubeUrl: id, backgroundAssetId: null });
  };

  const clearYoutube = () => {
    setYoutube('');
    setInvalidYoutube(false);
    store.setSelection({ youtubeVideoId: null });
    save({ backgroundYoutubeUrl: null });
  };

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
        <label className="flex max-w-sm items-center gap-3 text-sm">
          <span className="text-muted-foreground">{t('music.volume')}</span>
          <input
            type="range"
            min={0}
            max={100}
            value={volume}
            onChange={(event) => {
              const next = Number(event.target.value);
              setVolume(next);
              store.setVolume(next);
            }}
            onPointerUp={() => save({ musicVolume: volume })}
            onKeyUp={() => save({ musicVolume: volume })}
            className="flex-1 accent-current"
          />
        </label>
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
            aria-pressed={!store.backgroundAssetId && !store.youtubeVideoId}
            className={`relative flex aspect-video w-32 flex-col items-center justify-center gap-1 rounded-lg text-left text-xs transition ${
              !store.backgroundAssetId && !store.youtubeVideoId
                ? 'border-2 border-dotted border-ink dark:border-white'
                : 'border-2 border-dotted border-black/25 hover:border-ink/50 dark:border-white/30 dark:hover:border-white/50'
            }`}
          >
            <span className="font-medium">{t('background.none')}</span>
            <span className="text-[10px] text-muted-foreground">{t('background.noneBody')}</span>
            {!store.backgroundAssetId && !store.youtubeVideoId ? (
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 w-1.5 rounded-l-lg bg-ink dark:bg-white"
              />
            ) : null}
          </button>
          {backgrounds.map((asset) => (
            <button
              key={asset.id}
              type="button"
              onClick={() => chooseBackground(asset.id)}
              aria-pressed={store.backgroundAssetId === asset.id}
              className={`relative aspect-video w-32 overflow-hidden rounded-lg border-2 text-left ${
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
              {store.backgroundAssetId === asset.id ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-1.5 bg-ink dark:bg-white"
                />
              ) : null}
            </button>
          ))}
        </div>

        <div className="grid gap-2 border-t border-black/5 pt-4 dark:border-white/10">
          <div>
            <h3 className="text-sm font-medium">{t('background.youtubeTitle')}</h3>
            <p className="text-xs text-muted-foreground">{t('background.youtubeBody')}</p>
          </div>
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
          {store.youtubeVideoId ? (
            <Badge variant="sage">
              {t('background.youtubeSaved', { id: store.youtubeVideoId })}
            </Badge>
          ) : null}
          {selectedBackground ? (
            <p className="text-xs text-muted-foreground">
              {t('background.selected', { title: selectedBackground.title })}
            </p>
          ) : null}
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
