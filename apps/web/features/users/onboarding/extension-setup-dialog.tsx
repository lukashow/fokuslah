'use client';

import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Icon, type IconName } from '@fokuslah/ui';
import { Badge, PillButton, pillButtonClasses } from '@/components/design';
import { useMeQuery } from '@/features/users/hooks';
import { api } from '@/lib/api-client';

/**
 * Browser-extension setup during onboarding: install from a store, then sign
 * in with the account email and a one-time access token. The token preview
 * mirrors the extension popup so the user sees exactly what to type there.
 */
const STORE_LINKS: ReadonlyArray<{ key: 'chrome' | 'firefox'; icon: IconName; href: string }> = [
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

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  return `${Math.floor(safe / 60)}:${(safe % 60).toString().padStart(2, '0')}`;
}

export function ExtensionSetupDialog({ onDismiss }: { onDismiss: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = useTranslations('onboarding.ecosystem.extensionDialog');
  const me = useMeQuery();
  const [issued, setIssued] = useState<{ token: string; expiresAt: number } | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [copied, setCopied] = useState<'email' | 'token' | null>(null);

  const issue = useMutation({
    mutationFn: async () => {
      const { data, error } = await api.POST('/auth/extension-login-token');
      if (!data) throw error ?? new Error('Failed to issue extension login token');
      return data;
    },
    onSuccess: (data) => {
      const expiresAt = Date.parse(data.expiresAt);
      setIssued({ token: data.token, expiresAt });
      setSecondsLeft(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)));
      setCopied(null);
    },
  });

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  // Issue one token as soon as the dialog opens so the preview is populated.
  const issuedOnMount = useRef(false);
  useEffect(() => {
    if (issuedOnMount.current) return;
    issuedOnMount.current = true;
    issue.mutate();
    // The mutation object is stable enough for this one-shot mount effect.
  }, []);

  useEffect(() => {
    if (!issued) return;
    const tick = () =>
      setSecondsLeft(Math.max(0, Math.ceil((issued.expiresAt - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [issued]);

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(null), 2000);
    return () => window.clearTimeout(id);
  }, [copied]);

  const copy = async (field: 'email' | 'token', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(field);
    } catch {
      // Clipboard access can be blocked outside a user gesture.
    }
  };

  const email = me.data?.email ?? '';
  const expired = issued !== null && secondsLeft === 0;

  return (
    <dialog
      ref={ref}
      aria-labelledby="extension-setup-heading"
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      className="dialog-anim m-auto w-[min(92vw,32rem)] rounded-card border border-border bg-background p-6 text-foreground shadow-xl backdrop:bg-black/45"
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
          <p className="text-xs text-muted-foreground">{t('login.body')}</p>

          {/* A static preview of the extension popup, using the web design tokens. */}
          <div className="rounded-tile border border-black/10 bg-gradient-to-br from-[#ececfe] via-[#f7f8fa] to-[#e3f4fd] p-3 dark:border-white/15 dark:from-[#1d1e24] dark:via-[#22232a] dark:to-[#1b2530]">
            <div className="mx-auto flex w-full max-w-[19rem] flex-col gap-3 rounded-card border border-black/10 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#1d1e24]">
              <div className="flex flex-col gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-ink dark:text-white">
                  <Icon name="target-arrow" className="size-4" />
                  Fokuslah!
                </span>
                <span className="text-xl font-semibold leading-tight text-ink dark:text-white">
                  {t('login.previewTitle')}
                </span>
              </div>

              <div className="flex flex-col gap-2">
                <label className="flex flex-col gap-1 text-xs font-semibold text-ink dark:text-white">
                  {t('login.emailLabel')}
                  <span className="flex items-center gap-2">
                    <input
                      readOnly
                      value={email}
                      aria-label={t('login.emailLabel')}
                      className="h-9 min-w-0 flex-1 rounded-control border border-black/10 bg-white/70 px-2.5 font-mono text-xs text-ink dark:border-white/15 dark:bg-white/5 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => void copy('email', email)}
                      disabled={!email}
                      className="shrink-0 rounded-control border border-black/10 px-2 py-1 text-[11px] font-medium text-ink hover:bg-black/5 disabled:opacity-50 dark:border-white/15 dark:text-white dark:hover:bg-white/10"
                    >
                      {copied === 'email' ? t('login.copied') : t('login.copy')}
                    </button>
                  </span>
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-ink dark:text-white">
                  {t('login.passwordLabel')}
                  <span className="flex items-center gap-2">
                    <input
                      readOnly
                      value={issued ? issued.token : ''}
                      placeholder={
                        issue.isPending ? t('login.generating') : t('login.tokenPlaceholder')
                      }
                      aria-label={t('login.passwordLabel')}
                      className="h-9 min-w-0 flex-1 rounded-control border border-black/10 bg-white/70 px-2.5 font-mono text-xs tracking-[0.2em] text-ink dark:border-white/15 dark:bg-white/5 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => issued && void copy('token', issued.token)}
                      disabled={!issued}
                      className="shrink-0 rounded-control border border-black/10 px-2 py-1 text-[11px] font-medium text-ink hover:bg-black/5 disabled:opacity-50 dark:border-white/15 dark:text-white dark:hover:bg-white/10"
                    >
                      {copied === 'token' ? t('login.copied') : t('login.copy')}
                    </button>
                  </span>
                </label>
              </div>

              <span
                className={pillButtonClasses({
                  variant: 'primary',
                  size: 'sm',
                  className: 'w-full',
                })}
              >
                {t('login.signIn')}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs tabular-nums text-muted-foreground" role="status">
              {issue.isPending
                ? t('login.generating')
                : expired
                  ? t('login.expired')
                  : issued
                    ? t('login.expiresIn', { time: formatCountdown(secondsLeft) })
                    : null}
            </span>
            <PillButton
              variant="ghost"
              size="sm"
              disabled={issue.isPending}
              onClick={() => issue.mutate()}
            >
              <Icon name="refresh" className="size-3.5" />
              {issued ? t('login.regenerate') : t('login.generate')}
            </PillButton>
          </div>
          {issue.isError ? (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              {t('login.error')}
            </p>
          ) : null}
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
