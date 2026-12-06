'use client';

import { useEffect, useRef, useState } from 'react';
import { useAmbienceStore } from '../stores/ambience';
import { useMediaAssetsQuery } from '../api/catalog';
import { CanyonAmbience } from './canyon-ambience';

const YOUTUBE_EMBED = 'https://www.youtube-nocookie.com/embed';

/**
 * The selected ambience background rendered inside the focus session scene
 * container (FR-TLS-19): built-in image or looping video, or the user's
 * YouTube video (BR-TLS-06). Without a selection the scene falls back to the
 * soft default gradient. Reduced-motion users get the poster instead of video.
 *
 * The scene renders two crossfading backdrop layers (in-card and fullscreen);
 * `active` marks the one that is visible, and only the active layer's YouTube
 * iframe carries sound — volume is set through the iframe's JS API via
 * postMessage (muted by default; see the Focus soundscapes drawer).
 */
export function FocusSceneBackdrop({ active = true }: { active?: boolean }) {
  const store = useAmbienceStore();
  const assets = useMediaAssetsQuery();
  const [reducedMotion, setReducedMotion] = useState(false);
  const iframe = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  const background = (assets.data ?? []).find(
    (asset) =>
      asset.id === store.backgroundAssetId &&
      (asset.kind === 'BACKGROUND_IMAGE' || asset.kind === 'BACKGROUND_VIDEO'),
  );
  const poster = (assets.data ?? []).find((asset) => asset.kind === 'BACKGROUND_IMAGE');

  // Drive the embedded player's volume (0–100; 0 mutes). The volume is only
  // applied to the active layer; the fading layer stays silent. While a
  // separate music track is playing, the video keeps running muted.
  const separateMusicPlaying = store.isPlaying;
  const effectiveVolume = separateMusicPlaying ? 0 : store.youtubeVolume;
  const muted = effectiveVolume <= 0;
  useEffect(() => {
    const element = iframe.current;
    if (!element || !store.youtubeVideoId || !active) return;
    const command = { event: 'command', func: 'setVolume', args: [effectiveVolume] };
    element.contentWindow?.postMessage(JSON.stringify(command), '*');
    if (muted) {
      element.contentWindow?.postMessage(JSON.stringify({ event: 'command', func: 'mute' }), '*');
    } else {
      element.contentWindow?.postMessage(JSON.stringify({ event: 'command', func: 'unMute' }), '*');
    }
  }, [effectiveVolume, store.youtubeVideoId, active, muted]);

  const sceneClass =
    'bg-[radial-gradient(circle_at_15%_20%,#D3D5FD_0%,#F7F8FA_50%,#C6E4F8_100%)] dark:bg-[radial-gradient(circle_at_15%_20%,#31255A_0%,#151722_48%,#1B2838_100%)]';

  const { brightness, contrast, saturation, temperature, blur } = store.backgroundSettings;
  const filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)${blur > 0 ? ` blur(${blur}px)` : ''}`;
  const temperatureColor = temperature === 0 ? null : temperature > 0 ? '#ff9a3c' : '#4aa8ff';

  let media: React.ReactNode = null;
  if (store.backgroundScene === 'YOUTUBE' && store.youtubeVideoId) {
    media = reducedMotion ? (
      poster ? (
        <img src={poster.url} alt="" className="size-full object-cover" />
      ) : (
        <div className={`size-full ${sceneClass}`} />
      )
    ) : (
      <iframe
        ref={iframe}
        title=""
        src={`${YOUTUBE_EMBED}/${store.youtubeVideoId}?autoplay=1&mute=1&loop=1&playlist=${store.youtubeVideoId}&controls=0&modestbranding=1&playsinline=1&rel=0&enablejsapi=1`}
        allow="autoplay; encrypted-media"
        className="absolute left-1/2 top-1/2 h-[56.25vw] min-h-full w-[177.78vh] min-w-full -translate-x-1/2 -translate-y-1/2 border-0"
      />
    );
  } else if (background?.kind === 'BACKGROUND_VIDEO') {
    media = reducedMotion ? (
      poster ? (
        <img src={poster.url} alt="" className="size-full object-cover" />
      ) : (
        <div className={`size-full ${sceneClass}`} />
      )
    ) : (
      <video
        src={background.url}
        poster={poster?.url}
        autoPlay
        muted
        loop
        playsInline
        className="size-full object-cover"
      />
    );
  } else if (background?.kind === 'BACKGROUND_IMAGE') {
    media = <img src={background.url} alt="" className="size-full object-cover" />;
  } else if (store.backgroundScene === 'CANYON') {
    media = <CanyonAmbience paused={!active} />;
  } else if (store.backgroundScene === 'FIREPLACE') {
    media = reducedMotion ? (
      <div className={`size-full ${sceneClass}`} />
    ) : (
      <iframe
        title=""
        src="/animations/cozy-fireplace.html"
        tabIndex={-1}
        className="size-full border-0"
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      data-testid="scene-backdrop"
      className="pointer-events-none absolute inset-0 z-0 select-none overflow-hidden"
    >
      <div
        className={`absolute inset-0 ${media ? '' : sceneClass}`}
        style={{ filter, transform: blur > 0 ? 'scale(1.04)' : undefined }}
      >
        {media}
      </div>
      {temperatureColor ? (
        <div
          className="absolute inset-0 mix-blend-soft-light"
          style={{
            backgroundColor: temperatureColor,
            opacity: (Math.abs(temperature) / 100) * 0.32,
          }}
        />
      ) : null}
    </div>
  );
}
