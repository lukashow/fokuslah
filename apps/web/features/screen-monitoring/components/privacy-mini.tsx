'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import { PillButton } from '@/components/design/pill-button';
import type { ScreenLease } from '../screen-lease';

type MiniHost = Window & { documentPictureInPicture?: { requestWindow(): Promise<Window> } };

export function isPrivacyShortcut(event: KeyboardEvent) {
  return (
    !event.defaultPrevented &&
    !event.repeat &&
    !event.isComposing &&
    !event.ctrlKey &&
    !event.metaKey &&
    event.altKey &&
    event.shiftKey &&
    event.code === 'KeyP'
  );
}

/** Separate document, same host and pause state. Never mirror the shared image into PiP. */
export function PrivacyMini({
  lease,
  owner,
  session,
  paused,
}: {
  lease: ScreenLease;
  owner: string;
  session: string;
  paused: boolean;
}) {
  const t = useTranslations('screen');
  const title = t('miniTitle');
  const [mini, setMini] = useState<Window | null>(null);
  const [failed, setFailed] = useState(false);
  const generation = useRef(0);
  const pending = useRef(false);
  useEffect(
    () => () => {
      generation.current++;
    },
    [owner, session],
  );
  useEffect(() => {
    if (!mini) return;
    mini.document.documentElement.lang = document.documentElement.lang;
    mini.document.title = title;
    const key = (event: KeyboardEvent) => {
      if (!isPrivacyShortcut(event)) return;
      event.preventDefault();
      lease.toggleChecks(owner, session);
    };
    const close = () => setMini(null);
    mini.addEventListener('keydown', key);
    mini.addEventListener('pagehide', close);
    return () => {
      mini.removeEventListener('keydown', key);
      mini.removeEventListener('pagehide', close);
      mini.close();
    };
  }, [mini, lease, owner, session, title]);
  const api =
    typeof window === 'undefined' ? undefined : (window as MiniHost).documentPictureInPicture;
  if (!api) return null;
  const open = async () => {
    if (pending.current || mini) return;
    pending.current = true;
    const ticket = generation.current;
    setFailed(false);
    try {
      const w = await api.requestWindow();
      if (ticket !== generation.current || !lease.for(owner, session)) w.close();
      else setMini(w);
    } catch {
      if (ticket === generation.current) setFailed(true);
    } finally {
      pending.current = false;
    }
  };
  return (
    <>
      <PillButton size="sm" variant="outline" onClick={() => void open()} disabled={!!mini}>
        {t('miniTitle')}
      </PillButton>
      {failed && <p role="status">{t('miniUnavailable')}</p>}
      {mini &&
        createPortal(
          <main>
            <h1>{t('miniTitle')}</h1>
            <button
              type="button"
              aria-keyshortcuts="Alt+Shift+P"
              onClick={() => lease.toggleChecks(owner, session)}
            >
              {t(paused ? 'live.resumeChecks' : 'live.pauseChecks')}
            </button>
            <p role="status">{t(paused ? 'live.privacyPaused' : 'live.pauseShortcut')}</p>
          </main>,
          mini.document.body,
        )}
    </>
  );
}
