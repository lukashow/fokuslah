'use client';

import { useEffect, useRef } from 'react';
import { useAuthStore } from '@/providers/auth-provider';
import { AccountAccessToken } from '../account-access-token';
import { useMeQuery } from '../hooks';
import { useTranslations } from 'next-intl';
import { Icon, type IconName } from '@fokuslah/ui';
import { Badge, PillButton } from '@/components/design';

/**
 * Browser-extension setup during onboarding: install from a store, then sign
 * in with the account email and the shared account sign-in token.
 */
const STORE_LINKS: ReadonlyArray<{ key: 'chrome' | 'firefox'; icon: IconName; href: string }> = [
  {
    key: 'chrome',
    icon: 'brand-chrome',
    href: 'https://chromewebstore.google.com/detail/fokuslah/icplnblgggnhmgelhidpmgpogaabbhdj',
  },
  {
    key: 'firefox',
    icon: 'brand-firefox',
    href: 'https://addons.mozilla.org/en-US/firefox/addon/fokuslah/',
  },
];

export function ExtensionSetupDialog({ onDismiss }: { onDismiss: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const owner = useAuthStore((state) => state.session?.userId);
  const me = useMeQuery();
  const t = useTranslations('onboarding.ecosystem.extensionDialog');
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="extension-setup-heading"
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      className="dialog-anim m-auto max-h-[90dvh] w-[min(92vw,32rem)] overflow-y-auto rounded-card border border-border bg-background p-6 text-foreground shadow-xl backdrop:bg-black/45"
    >
      <div className="flex flex-col gap-5">
        <div>
          <Badge variant="ink">{t('eyebrow')}</Badge>
          <h2 id="extension-setup-heading" className="mt-4 text-2xl font-semibold">
            {t('title')}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{t('subtitle')}</p>
        </div>

        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-ink dark:text-white">{t('install.title')}</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {STORE_LINKS.map((store) => (
              <a
                key={store.key}
                href={store.href}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2.5 rounded-control border border-black/10 bg-white px-3 py-2 text-ink transition-colors hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/15 dark:focus-visible:ring-white/60"
              >
                <Icon name={store.icon} className="size-6" />
                <span className="flex flex-col leading-tight">
                  <span className="text-[10px] font-medium uppercase tracking-wide opacity-60">
                    {t('install.getFrom')}
                  </span>
                  <span className="text-sm font-semibold">{t(`install.${store.key}`)}</span>
                </span>
              </a>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-ink dark:text-white">{t('login.title')}</h3>
          {me.isError ? (
            <PillButton size="sm" variant="outline" onClick={() => void me.refetch()}>
              {t('login.retry')}
            </PillButton>
          ) : me.data && me.data.id === owner ? (
            <AccountAccessToken
              key={me.data.id}
              ownerId={me.data.id}
              email={me.data.email}
              timezone={me.data.preferences?.timezone}
              onboarding
            />
          ) : (
            <p role="status" className="text-sm text-muted-foreground">
              {t('login.loading')}
            </p>
          )}
        </section>

        <div className="flex items-center justify-end">
          <PillButton variant="outline" onClick={onDismiss}>
            {t('close')}
          </PillButton>
        </div>
      </div>
    </dialog>
  );
}
