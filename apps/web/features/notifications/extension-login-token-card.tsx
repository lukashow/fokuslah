'use client';

import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import { PillButton, Surface } from '@/components/design';
import { useMeQuery } from '@/features/users/hooks';
import { api } from '@/lib/api-client';

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function ExtensionLoginTokenCard() {
  const t = useTranslations('pwa');
  const me = useMeQuery();
  const [issued, setIssued] = useState<{ token: string; expiresAt: number } | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [copiedField, setCopiedField] = useState<'email' | 'code' | null>(null);

  const issueMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await api.POST('/auth/extension-login-token');
      if (!data) throw error ?? new Error('Failed to issue extension login code');
      return data;
    },
    onSuccess: (data) => {
      const expiresAt = Date.parse(data.expiresAt);
      setIssued({ token: data.token, expiresAt });
      setSecondsLeft(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)));
      setCopiedField(null);
    },
  });

  useEffect(() => {
    if (!issued) return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((issued.expiresAt - Date.now()) / 1000));
      setSecondsLeft(remaining);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [issued]);

  useEffect(() => {
    if (!copiedField) return;
    const id = window.setTimeout(() => setCopiedField(null), 2000);
    return () => window.clearTimeout(id);
  }, [copiedField]);

  const copyValue = async (field: 'email' | 'code', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
    } catch {
      // Clipboard API may be unavailable in restricted contexts.
    }
  };

  const active = issued !== null && secondsLeft > 0;
  const expired = issued !== null && secondsLeft === 0;
  const email = me.data?.email ?? '';

  return (
    <Surface className="flex flex-col gap-4" data-testid="extension-login-token-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="flex items-center gap-2 text-lg font-medium tracking-tight text-ink dark:text-white">
            <Icon name="puzzle" className="size-5 text-muted-foreground" />
            {t('extensionLoginTitle')}
          </h2>
          <p className="text-sm text-muted-foreground">{t('extensionLoginBody')}</p>
        </div>
        <PillButton
          size="sm"
          disabled={issueMutation.isPending}
          onClick={() => issueMutation.mutate()}
        >
          {issueMutation.isPending
            ? t('extensionLoginGenerating')
            : issued
              ? t('extensionLoginRegenerate')
              : t('extensionLoginGenerate')}
        </PillButton>
      </div>

      {issueMutation.isError && (
        <p role="alert" className="text-sm text-destructive">
          {t('extensionLoginError')}
        </p>
      )}

      {active && issued && (
        <div className="grid gap-3 rounded-lg border border-black/10 bg-white/80 p-4 dark:border-white/15 dark:bg-white/5">
          {email && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-col">
                <span className="text-xs text-muted-foreground">{t('extensionLoginEmailLabel')}</span>
                <span className="font-mono text-sm text-ink dark:text-white">{email}</span>
              </div>
              <PillButton
                size="sm"
                variant="outline"
                onClick={() => void copyValue('email', email)}
              >
                {copiedField === 'email' ? (
                  <>
                    <Icon name="check" className="size-3.5" />
                    {t('extensionLoginCopied')}
                  </>
                ) : (
                  t('extensionLoginCopy')
                )}
              </PillButton>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/5 pt-3 dark:border-white/10">
            <div className="flex flex-col">
              <span className="text-xs text-muted-foreground">{t('extensionLoginCodeLabel')}</span>
              <span
                data-testid="extension-login-code"
                className="font-mono text-2xl font-semibold tracking-widest text-ink dark:text-white"
              >
                {issued.token}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs tabular-nums text-muted-foreground">
                {t('extensionLoginExpiresIn', { time: formatCountdown(secondsLeft) })}
              </span>
              <PillButton
                size="sm"
                variant="outline"
                onClick={() => void copyValue('code', issued.token)}
              >
                {copiedField === 'code' ? (
                  <>
                    <Icon name="check" className="size-3.5" />
                    {t('extensionLoginCopied')}
                  </>
                ) : (
                  t('extensionLoginCopy')
                )}
              </PillButton>
            </div>
          </div>

          <p className="text-xs text-muted-foreground">{t('extensionLoginHint')}</p>
        </div>
      )}

      {expired && (
        <p role="status" className="text-sm text-muted-foreground">
          {t('extensionLoginExpired')}
        </p>
      )}
    </Surface>
  );
}
