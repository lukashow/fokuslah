'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { DistractionSource } from '@fokuslah/shared';

type Props = {
  sources: DistractionSource[];
  startedAt: number;
  onAcknowledge: () => void;
};

export function ViolationOverlay({ sources, startedAt, onAcknowledge }: Props) {
  const t = useTranslations('monitoring.overlay');
  const [elapsed, setElapsed] = useState(0);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const update = () => setElapsed(Math.floor((Date.now() - startedAt) / 1000));
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [startedAt]);

  useEffect(() => {
    buttonRef.current?.focus();
  }, []);

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') onAcknowledge();
    },
    [onAcknowledge],
  );

  const primarySource = sources[0] ?? 'FACE_ABSENT';

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label={t('title')}
      onKeyDown={onKeyDown}
      className="fixed inset-0 z-[60] grid place-items-center bg-ink/60 backdrop-blur-sm p-4"
      style={{ colorScheme: 'dark' }}
    >
      <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-tile bg-[#1d1e24] p-6 text-center shadow-xl">
        <h2 className="text-lg font-semibold text-white">{t('title')}</h2>
        <p className="text-sm text-white/70">{t(`source.${primarySource}`)}</p>
        {sources.length > 1 && (
          <ul className="flex flex-wrap justify-center gap-2">
            {sources.slice(1).map((s) => (
              <li
                key={s}
                className="rounded-full bg-white/10 px-2 py-0.5 text-xs text-white/60"
              >
                {t(`source.${s}`)}
              </li>
            ))}
          </ul>
        )}
        <p
          className="tabular-nums text-3xl font-light text-white/90"
          aria-live="polite"
          aria-atomic="true"
        >
          {t('duration', { seconds: elapsed })}
        </p>
        <button
          ref={buttonRef}
          type="button"
          onClick={onAcknowledge}
          className="mt-2 w-full rounded-control bg-white px-5 py-3 text-sm font-semibold text-ink shadow-sm transition-colors hover:bg-white/90 focus:outline-none focus:ring-2 focus:ring-white/50"
        >
          {t('imBack')}
        </button>
      </div>
    </div>
  );
}
