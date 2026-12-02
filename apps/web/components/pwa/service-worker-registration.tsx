'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { usePathname } from '@/i18n/navigation';

export function ServiceWorkerRegistration() {
  const t = useTranslations('pwa');
  const pathname = usePathname();
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    // Failure to install (e.g. restricted browser settings) must not break the website.
    void navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((registration) => {
        setWaiting(registration.waiting);
        registration.addEventListener('updatefound', () => {
          const worker = registration.installing;
          worker?.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller)
              setWaiting(registration.waiting);
          });
        });
      })
      .catch(() => {});
  }, []);

  if (!waiting || pathname.includes('/focus/session')) return null;
  return (
    <div
      role="status"
      data-testid="pwa-update"
      className="fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-control border border-white/80 bg-white/95 px-3 py-2 text-xs shadow-lg backdrop-blur dark:border-white/10 dark:bg-[#1d1e24]/95"
    >
      <span>{t('updateAvailable')}</span>
      <button
        type="button"
        className="font-medium underline underline-offset-2"
        onClick={() => {
          navigator.serviceWorker.addEventListener(
            'controllerchange',
            () => window.location.reload(),
            {
              once: true,
            },
          );
          waiting.postMessage({ type: 'SKIP_WAITING' });
        }}
      >
        {t('reload')}
      </button>
    </div>
  );
}
