'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toDataURL } from 'qrcode';
import { Icon, type IconName } from '@fokuslah/ui';
import { Badge } from '@/components/design';

/** Store search links keep working until the public listings exist. */
const ANDROID_URL = 'https://play.google.com/store/search?q=fokuslah&c=apps';
const STORES: ReadonlyArray<{ key: 'chrome' | 'firefox'; icon: IconName; href: string }> = [
  {
    key: 'chrome',
    icon: 'brand-chrome',
    href: 'https://chromewebstore.google.com/search/fokuslah',
  },
  {
    key: 'firefox',
    icon: 'brand-firefox',
    href: 'https://addons.mozilla.org/en-US/firefox/search/?q=fokuslah',
  },
];

function detectBrowser(): 'chrome' | 'firefox' | null {
  if (typeof navigator === 'undefined') return null;
  if (/firefox/i.test(navigator.userAgent)) return 'firefox';
  if (/chrome|chromium|edg/i.test(navigator.userAgent)) return 'chrome';
  return null;
}

export function EcosystemStep() {
  const t = useTranslations('onboarding.ecosystem');
  const [qr, setQr] = useState<string | null>(null);
  const [browser, setBrowser] = useState<'chrome' | 'firefox' | null>(null);

  useEffect(() => {
    setBrowser(detectBrowser());
    let active = true;
    void toDataURL(ANDROID_URL, {
      width: 168,
      margin: 1,
      color: { dark: '#141414', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQr(url);
      })
      .catch(() => setQr(null));
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          {t('eyebrow')}
        </p>
        <h1 className="mt-2 text-3xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[34px]">
          {t('title')}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <section className="flex flex-col gap-4 rounded-tile border border-black/10 p-5 dark:border-white/15">
          <div className="flex items-start justify-between gap-2">
            <span className="grid size-9 place-items-center rounded-control bg-sage text-ink">
              <Icon name="brand-android" className="size-5" />
            </span>
            <Badge variant="neutral">{t('android.badge')}</Badge>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-ink dark:text-white">{t('android.title')}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{t('android.benefit')}</p>
          </div>
          <div className="flex items-center gap-4">
            {qr ? (
              <span className="hidden rounded-control border border-black/10 bg-white p-1.5 sm:block">
                {/* A locally generated data URL — never a network request. */}
                <img src={qr} alt={t('android.qrAlt')} width={96} height={96} />
              </span>
            ) : null}
            <a
              href={ANDROID_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-control bg-ink px-3.5 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 dark:bg-white dark:text-ink"
            >
              <Icon name="brand-google-play" className="size-4" />
              {t('android.action')}
            </a>
          </div>
          <p className="text-[11px] text-muted-foreground">{t('android.qrHint')}</p>
        </section>

        <section className="flex flex-col gap-4 rounded-tile border border-black/10 p-5 dark:border-white/15">
          <div className="flex items-start justify-between gap-2">
            <span className="grid size-9 place-items-center rounded-control bg-sky text-ink">
              <Icon name="puzzle" className="size-5" />
            </span>
            <Badge variant="neutral">{t('browser.badge')}</Badge>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-ink dark:text-white">{t('browser.title')}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{t('browser.benefit')}</p>
          </div>
          <div className="flex flex-col gap-2">
            {STORES.map((store) => {
              const suggested = browser === store.key;
              return (
                <a
                  key={store.key}
                  href={store.href}
                  target="_blank"
                  rel="noreferrer"
                  className={`inline-flex items-center gap-2.5 rounded-control border px-3 py-2 text-xs font-medium transition-colors ${
                    suggested
                      ? 'border-ink bg-lavender/50 text-ink dark:border-lavender dark:bg-lavender/15 dark:text-white'
                      : 'border-black/10 text-ink hover:bg-black/[0.03] dark:border-white/15 dark:text-white dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <Icon name={store.icon} className="size-4" />
                  {t(`browser.${store.key}`)}
                  {suggested ? (
                    <span className="ml-auto text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {t('browser.detected')}
                    </span>
                  ) : null}
                </a>
              );
            })}
          </div>
          <p className="text-[11px] text-muted-foreground">{t('browser.hint')}</p>
        </section>
      </div>
    </div>
  );
}
