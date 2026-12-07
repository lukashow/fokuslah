'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';
import { PillButton, Surface } from '@/components/design';
import { ExtensionLoginPreview } from './extension-login-preview';
import { api } from '@/lib/api-client';

/** Confirmation before replacing the previous extension access token. */
function ConfirmTokenDialog({
  first,
  pending,
  onCancel,
  onConfirm,
}: {
  first: boolean;
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = useTranslations('settings.account.accessToken');

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="access-token-confirm-title"
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!pending) onCancel();
      }}
      className="dialog-anim m-auto w-[min(92vw,28rem)] rounded-card border border-border bg-background p-6 text-foreground shadow-xl backdrop:bg-black/45"
    >
      <h2 id="access-token-confirm-title" className="text-xl font-semibold">
        {t(first ? 'confirmFirstTitle' : 'confirmTitle')}
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {t(first ? 'confirmFirstBody' : 'confirmBody')}
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
        <PillButton variant="ghost" disabled={pending} onClick={onCancel}>
          {t('cancel')}
        </PillButton>
        <PillButton disabled={pending} onClick={onConfirm}>
          {t(pending ? 'generating' : 'confirm')}
        </PillButton>
      </div>
    </dialog>
  );
}

/** Account Settings manages the reusable credential shared by Web and Extension. */
function TokenHelp({
  title,
  body,
  email,
  issued,
  tokenPlaceholder,
  variant,
}: {
  title: string;
  body: string;
  email: string;
  issued: string | null;
  tokenPlaceholder: string;
  variant: 'extension' | 'web';
}) {
  return (
    <details className="group rounded-tile border border-black/10 dark:border-white/15">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-medium text-ink dark:text-white [&::-webkit-details-marker]:hidden">
        {title}
        <Icon
          name="chevron-down"
          className={cn(
            'size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180',
          )}
        />
      </summary>
      <div className="flex flex-col gap-3 border-t border-black/10 p-4 dark:border-white/10">
        <p className="text-xs text-muted-foreground">{body}</p>
        <ExtensionLoginPreview
          variant={variant}
          email={email}
          token={issued}
          tokenPlaceholder={tokenPlaceholder}
        />
      </div>
    </details>
  );
}

export function AccountAccessToken({
  ownerId,
  email,
  timezone,
  onboarding = false,
}: {
  ownerId: string;
  email: string;
  timezone?: string;
  onboarding?: boolean;
}) {
  const t = useTranslations('settings.account.accessToken');
  const format = useFormatter();
  const headingId = useId();
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [issued, setIssued] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState<'GENERATE' | 'REGENERATE' | null>(null);
  const query = useQueryClient();
  const statusKey = ['users', 'shared-sign-in-token', ownerId] as const;
  const status = useQuery({
    queryKey: statusKey,
    queryFn: async () => {
      const { data, error } = await api.GET('/auth/extension-login-token');
      if (!data) throw error ?? new Error('Missing sign-in token status');
      return data;
    },
  });
  const configured = status.data?.configured === true;

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(id);
  }, [copied]);

  const issue = useMutation({
    mutationFn: async (intent: 'GENERATE' | 'REGENERATE') => {
      const { data, error } = await api.POST('/auth/extension-login-token', { body: { intent } });
      if (!data) throw error ?? new Error('Failed to issue extension login token');
      return data;
    },
    onSuccess: (data) => {
      query.setQueryData(statusKey, { configured: true });
      setGeneratedAt(data.generatedAt);
      setIssued(data.token);
      setConfirming(null);
      setCopied(false);
    },
    onError: () => {
      setConfirming(null);
      void status.refetch();
    },
  });

  const copy = async () => {
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(issued);
      setCopied(true);
    } catch {
      // Clipboard access can be blocked outside a user gesture.
    }
  };

  const guides = (
    <>
      <TokenHelp
        variant="extension"
        title={t(onboarding ? 'guideExtension' : 'howTo')}
        body={t('howToBody')}
        email={email}
        issued={issued}
        tokenPlaceholder={t('howToPlaceholder')}
      />
      <TokenHelp
        variant="web"
        title={t(onboarding ? 'guideWeb' : 'howToWeb')}
        body={t('howToWebBody')}
        email={email}
        issued={issued}
        tokenPlaceholder={t('howToPlaceholder')}
      />
    </>
  );

  return (
    <Surface>
      <section aria-labelledby={headingId} className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id={headingId} className="text-lg font-medium">
              {t('title')}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{t('description')}</p>
          </div>
          <PillButton
            size="sm"
            variant="outline"
            disabled={!status.data || status.isError || issue.isPending}
            onClick={() => setConfirming(configured ? 'REGENERATE' : 'GENERATE')}
          >
            {t(configured ? 'regenerate' : 'generate')}
          </PillButton>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-tile border border-black/10 p-4 dark:border-white/15">
          {status.isPending ? (
            <span role="status" className="text-sm text-muted-foreground">
              {t('statusLoading')}
            </span>
          ) : status.isError ? (
            <>
              <span role="alert" className="text-sm text-destructive">
                {t('statusError')}
              </span>
              <PillButton size="sm" onClick={() => void status.refetch()}>
                {t('statusRetry')}
              </PillButton>
            </>
          ) : configured ? (
            <span className="inline-flex items-center gap-2 text-sm font-medium text-emerald-600 dark:text-emerald-400">
              <Icon name="circle-check" className="size-4 shrink-0" />
              {generatedAt
                ? t('generatedOn', {
                    date: format.dateTime(new Date(generatedAt), {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                      ...(timezone ? { timeZone: timezone } : {}),
                    }),
                  })
                : t('configured')}
            </span>
          ) : (
            <span className="inline-flex items-center gap-2 text-sm font-medium text-red-600 dark:text-red-400">
              <Icon name="circle-x" className="size-4 shrink-0" />
              {t('notConfigured')}
            </span>
          )}
        </div>

        {issued ? (
          <div className="rounded-tile border border-black/10 bg-white/80 p-4 dark:border-white/15 dark:bg-white/5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-col">
                <span className="text-xs text-muted-foreground">{t('tokenLabel')}</span>
                <span className="break-all font-mono text-base font-semibold text-ink dark:text-white">
                  {issued}
                </span>
              </div>
              <PillButton size="sm" variant="outline" onClick={() => void copy()}>
                {copied ? (
                  <>
                    <Icon name="check" className="size-3.5" />
                    {t('copied')}
                  </>
                ) : (
                  t('copy')
                )}
              </PillButton>
            </div>
            <strong className="mt-2 block text-xs font-semibold text-ink dark:text-white">
              {t('once')}
            </strong>
          </div>
        ) : null}

        {issue.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {t('error')}
          </p>
        ) : null}

        {onboarding ? (
          <details open className="group rounded-tile border border-black/10 dark:border-white/15">
            <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
              {t('guideTitle')}
            </summary>
            <div className="flex flex-col gap-3 px-4 pb-4">{guides}</div>
          </details>
        ) : (
          guides
        )}
      </section>

      {confirming ? (
        <ConfirmTokenDialog
          first={confirming === 'GENERATE'}
          pending={issue.isPending}
          onCancel={() => setConfirming(null)}
          onConfirm={() => issue.mutate(confirming)}
        />
      ) : null}
    </Surface>
  );
}
