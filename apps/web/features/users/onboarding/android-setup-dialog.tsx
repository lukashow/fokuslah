'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Icon, type IconName } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';
import { Badge, PillButton, pillButtonClasses } from '@/components/design';

/**
 * Android companion setup, opened from the mobile proctoring rows during
 * onboarding. The invite path is for research participants, testers and
 * hackathon judges; the public path offers the standard APK or the extended
 * ADB-only build that also enables app blocking.
 */
const STANDARD_APK_PATH = '/downloads/android-latest?edition=standard';
const EXTENDED_APK_PATH = '/downloads/android-latest';

// Placeholders until the Play invitation and listing URLs are published.
const INVITE_LINK_PLACEHOLDER = '#';
const PLAY_STORE_LINK_PLACEHOLDER = '#';

type Audience = 'invited' | 'public';
type View = 'choice' | Audience;

const AUDIENCES: ReadonlyArray<{
  key: Audience;
  icon: IconName;
}> = [
  { key: 'invited', icon: 'users' },
  { key: 'public', icon: 'world' },
];

const INVITE_STEPS = ['link', 'signIn', 'accept', 'install'] as const;
const NEXT_STEPS = ['signIn', 'follow', 'done'] as const;

/** Collapsed help shown on both install paths once the app is on the phone. */
function SignInNextSteps() {
  const t = useTranslations('onboarding.ecosystem.androidDialog.nextSteps');
  return (
    <details className="group rounded-tile border border-black/10 dark:border-white/15">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-medium text-ink dark:text-white [&::-webkit-details-marker]:hidden">
        {t('title')}
        <Icon
          name="chevron-down"
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
        />
      </summary>
      <ol className="flex flex-col gap-2 border-t border-black/10 px-4 py-3 text-xs text-muted-foreground dark:border-white/10">
        {NEXT_STEPS.map((step, index) => (
          <li key={step} className="flex items-start gap-2">
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-black/[0.06] text-[10px] font-semibold text-ink dark:bg-white/10 dark:text-white">
              {index + 1}
            </span>
            <span className="pt-0.5">{t(`steps.${step}`)}</span>
          </li>
        ))}
      </ol>
    </details>
  );
}

export function AndroidSetupDialog({ onDismiss }: { onDismiss: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = useTranslations('onboarding.ecosystem.androidDialog');
  const [view, setView] = useState<View>('choice');

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="android-setup-heading"
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      className="dialog-anim m-auto w-[min(92vw,32rem)] rounded-card border border-border bg-background p-6 text-foreground shadow-xl backdrop:bg-black/45"
    >
      {view === 'choice' ? (
        <div className="flex flex-col gap-5">
          <div>
            <Badge variant="ink">{t('eyebrow')}</Badge>
            <h2 id="android-setup-heading" className="mt-4 text-2xl font-semibold">
              {t('title')}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{t('subtitle')}</p>
          </div>
          <div className="grid gap-2.5">
            {AUDIENCES.map((audience) => (
              <button
                key={audience.key}
                type="button"
                onClick={() => setView(audience.key)}
                className={cn(
                  'group flex items-start gap-3 rounded-tile border border-black/10 bg-white/60 p-4 text-left transition-colors hover:border-black/25 hover:bg-black/[0.02]',
                  'dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-white/25 dark:hover:bg-white/[0.05]',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 dark:focus-visible:ring-white/60',
                )}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-control bg-sage text-ink">
                  <Icon name={audience.icon} className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-ink dark:text-white">
                    {t(`audiences.${audience.key}.title`)}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {t(`audiences.${audience.key}.hint`)}
                  </span>
                </span>
                <Icon
                  name="arrow-right"
                  className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                />
              </button>
            ))}
          </div>
          <PillButton variant="outline" onClick={onDismiss}>
            {t('close')}
          </PillButton>
        </div>
      ) : null}

      {view === 'invited' ? (
        <div className="flex flex-col gap-5">
          <div>
            <Badge variant="ink">{t('eyebrow')}</Badge>
            <h2 id="android-setup-heading" className="mt-4 text-2xl font-semibold">
              {t('invited.title')}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{t('invited.body')}</p>
          </div>
          <ol className="flex flex-col divide-y divide-black/10 rounded-tile border border-black/10 dark:divide-white/10 dark:border-white/15">
            {INVITE_STEPS.map((step, index) => (
              <li key={step} className="flex items-start gap-3 p-4">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-ink text-xs font-semibold text-white dark:bg-white dark:text-ink">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink dark:text-white">
                    {t(`invited.steps.${step}`)}
                  </p>
                  {step === 'link' ? (
                    <a
                      href={INVITE_LINK_PLACEHOLDER}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-ink underline underline-offset-4 dark:text-white"
                    >
                      {t('invited.inviteLink')}
                      <Icon name="external-link" className="size-3.5" />
                    </a>
                  ) : null}
                  {step === 'install' ? (
                    <a
                      href={PLAY_STORE_LINK_PLACEHOLDER}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-ink underline underline-offset-4 dark:text-white"
                    >
                      {t('invited.playLink')}
                      <Icon name="external-link" className="size-3.5" />
                    </a>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
          <SignInNextSteps />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <PillButton variant="ghost" size="sm" onClick={() => setView('choice')}>
              {t('back')}
            </PillButton>
            <PillButton variant="outline" onClick={onDismiss}>
              {t('close')}
            </PillButton>
          </div>
        </div>
      ) : null}

      {view === 'public' ? (
        <div className="flex flex-col gap-5">
          <div>
            <Badge variant="ink">{t('eyebrow')}</Badge>
            <h2 id="android-setup-heading" className="mt-4 text-2xl font-semibold">
              {t('public.title')}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{t('public.body')}</p>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <a
              href={STANDARD_APK_PATH}
              className={pillButtonClasses({
                variant: 'primary',
                size: 'md',
                className: 'h-auto flex-col gap-0.5 py-3',
              })}
            >
              <span className="inline-flex items-center gap-2">
                <Icon name="download" className="size-4" />
                {t('public.standard')}
              </span>
              <span className="text-[11px] font-normal opacity-75">{t('public.standardHint')}</span>
            </a>
            <a
              href={EXTENDED_APK_PATH}
              className={pillButtonClasses({
                variant: 'outline',
                size: 'md',
                className: 'h-auto flex-col gap-0.5 py-3',
              })}
            >
              <span className="inline-flex items-center gap-2">
                <Icon name="download" className="size-4" />
                {t('public.extended')}
              </span>
              <span className="text-[11px] font-normal text-muted-foreground">
                {t('public.extendedHint')}
              </span>
            </a>
          </div>
          <p className="flex items-start gap-2 text-xs text-muted-foreground">
            <Icon name="info-circle" className="mt-0.5 size-3.5 shrink-0" />
            {t('public.adbNote')}
          </p>
          <SignInNextSteps />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <PillButton variant="ghost" size="sm" onClick={() => setView('choice')}>
              {t('back')}
            </PillButton>
            <PillButton variant="outline" onClick={onDismiss}>
              {t('close')}
            </PillButton>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
