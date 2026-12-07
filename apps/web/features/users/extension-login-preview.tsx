'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import { pillButtonClasses } from '@/components/design';

/**
 * Read-only preview showing where to paste an access token on Web or Extension.
 */
export function ExtensionLoginPreview({
  email,
  token,
  tokenPlaceholder,
  variant = 'extension',
}: {
  email: string;
  token: string | null;
  variant?: 'extension' | 'web';
  /** Shown in the credential field when no token is visible. */
  tokenPlaceholder?: string;
}) {
  const t = useTranslations('extensionLoginPreview');
  const web = useTranslations('auth.firebase');
  const credentialLabel = variant === 'web' ? web('signInToken') : t('passwordLabel');
  const [copied, setCopied] = useState<'email' | 'token' | null>(null);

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

  return (
    <div className="rounded-tile border border-black/10 bg-gradient-to-br from-[#ececfe] via-[#f7f8fa] to-[#e3f4fd] p-3 dark:border-white/15 dark:from-[#1d1e24] dark:via-[#22232a] dark:to-[#1b2530]">
      <div className="mx-auto flex w-full max-w-[19rem] flex-col gap-3 rounded-card border border-black/10 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#1d1e24]">
        <div className="flex flex-col gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-bold text-ink dark:text-white">
            <Icon name="target-arrow" className="size-4" />
            Fokuslah!
          </span>
          <span className="text-xl font-semibold leading-tight text-ink dark:text-white">
            {variant === 'web' ? web('loginTitle') : t('title')}
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-xs font-semibold text-ink dark:text-white">
            {t('emailLabel')}
            <span className="flex items-center gap-2">
              <input
                readOnly
                value={email}
                aria-label={t('emailLabel')}
                className="h-9 min-w-0 flex-1 rounded-control border border-black/10 bg-white/70 px-2.5 font-mono text-xs text-ink dark:border-white/15 dark:bg-white/5 dark:text-white"
              />
              <button
                type="button"
                onClick={() => void copy('email', email)}
                disabled={!email}
                className="shrink-0 rounded-control border border-black/10 px-2 py-1 text-[11px] font-medium text-ink hover:bg-black/5 disabled:opacity-50 dark:border-white/15 dark:text-white dark:hover:bg-white/10"
              >
                {copied === 'email' ? t('copied') : t('copy')}
              </button>
            </span>
          </label>

          <label className="flex flex-col gap-1 text-xs font-semibold text-ink dark:text-white">
            {credentialLabel}
            <span className="flex items-center gap-2">
              <input
                readOnly
                value={token ?? ''}
                placeholder={token ? undefined : tokenPlaceholder}
                aria-label={credentialLabel}
                className="h-9 min-w-0 flex-1 rounded-control border border-black/10 bg-white/70 px-2.5 font-mono text-xs tracking-[0.2em] text-ink dark:border-white/15 dark:bg-white/5 dark:text-white"
              />
              <button
                type="button"
                onClick={() => token && void copy('token', token)}
                disabled={!token}
                className="shrink-0 rounded-control border border-black/10 px-2 py-1 text-[11px] font-medium text-ink hover:bg-black/5 disabled:opacity-50 dark:border-white/15 dark:text-white dark:hover:bg-white/10"
              >
                {copied === 'token' ? t('copied') : t('copy')}
              </button>
            </span>
          </label>
        </div>

        <span
          className={pillButtonClasses({ variant: 'primary', size: 'sm', className: 'w-full' })}
        >
          {t('signIn')}
        </span>
      </div>
    </div>
  );
}
