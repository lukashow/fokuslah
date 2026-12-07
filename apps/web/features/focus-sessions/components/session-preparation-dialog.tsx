'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ModalOverlay, ModalPanel } from '@/components/motion/dashboard-motion';
import { PillButton } from '@/components/design';
import { formatClock } from '../timer';

const PREPARATION_SECONDS = 10;
const EXTENSION_SECONDS = 60;
const MAX_EXTENSIONS = 3;
const EXTENSION_WINDOW_SECONDS = 30;

/**
 * The active-session buffer: the paused timer resumes when this countdown
 * reaches zero or the host is ready. Extensions are limited to three and available only in the
 * final 30 seconds of the current preparation window.
 */
export function SessionPreparationDialog({
  busy,
  waitingForPause = false,
  onReady,
  onQuit,
}: {
  busy: boolean;
  waitingForPause?: boolean;
  onReady: () => void;
  onQuit: () => void;
}) {
  const t = useTranslations('focus.session.prepare');
  const [deadline, setDeadline] = useState(() => Date.now() + PREPARATION_SECONDS * 1000);
  const [now, setNow] = useState(() => Date.now());
  const [extensions, setExtensions] = useState(0);
  const ready = useRef(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);

  const remaining = Math.max(0, Math.ceil((deadline - now) / 1000));
  const canExtend =
    !busy && remaining > 0 && remaining <= EXTENSION_WINDOW_SECONDS && extensions < MAX_EXTENSIONS;

  const start = useCallback(() => {
    if (busy || waitingForPause || ready.current) return;
    ready.current = true;
    onReady();
  }, [busy, waitingForPause, onReady]);

  useEffect(() => {
    if (remaining === 0) start();
  }, [remaining, start]);

  const extend = () => {
    if (!canExtend) return;
    setExtensions((count) => count + 1);
    setDeadline((current) => current + EXTENSION_SECONDS * 1000);
  };

  return (
    <ModalOverlay
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-preparation-title"
      className="fixed inset-0 z-50 grid place-items-center bg-ink/60 bg-blur-sm p-4"
    >
      <ModalPanel className="flex w-full max-w-sm flex-col gap-4 rounded-tile bg-white p-6 dark:bg-[#1d1e24]">
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            {t('eyebrow')}
          </p>
          <h2
            id="session-preparation-title"
            className="mt-2 text-2xl font-semibold tracking-tight text-ink dark:text-white"
          >
            {t('title')}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{t('body')}</p>
        </div>

        <p
          role="timer"
          aria-live="polite"
          aria-label={t('remaining', { time: formatClock(remaining) })}
          className="text-center text-6xl font-normal tracking-tight tabular-nums text-ink dark:text-white"
        >
          {busy ? t('starting') : formatClock(remaining)}
        </p>

        <div className="flex flex-col gap-2">
          <PillButton type="button" disabled={busy || waitingForPause} onClick={start}>
            {t('startDirectly')}
          </PillButton>
          <PillButton
            type="button"
            variant="outline"
            disabled={!canExtend}
            title={extensions >= MAX_EXTENSIONS ? t('extendLimit') : undefined}
            onClick={extend}
          >
            {t('anotherMinute')}
          </PillButton>
          {extensions >= MAX_EXTENSIONS ? (
            <p className="text-center text-xs text-muted-foreground">{t('extendLimit')}</p>
          ) : remaining > EXTENSION_WINDOW_SECONDS ? (
            <p className="text-center text-xs text-muted-foreground">{t('extendHint')}</p>
          ) : null}
          <PillButton type="button" variant="ghost" disabled={busy} onClick={onQuit}>
            {t('quit')}
          </PillButton>
        </div>
      </ModalPanel>
    </ModalOverlay>
  );
}
