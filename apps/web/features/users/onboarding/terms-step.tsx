'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Icon, type IconName } from '@fokuslah/ui';

const POINTS: ReadonlyArray<{ key: 'onDevice' | 'control' | 'export'; icon: IconName }> = [
  { key: 'onDevice', icon: 'eye-off' },
  { key: 'control', icon: 'shield-lock' },
  { key: 'export', icon: 'database' },
];

export function TermsStep({
  accepted,
  onAccepted,
}: {
  accepted: boolean;
  onAccepted: (accepted: boolean) => void;
}) {
  const t = useTranslations('onboarding.terms');
  const locale = useLocale();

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

      <ul className="flex flex-col divide-y divide-black/10 rounded-tile border border-black/10 dark:divide-white/10 dark:border-white/15">
        {POINTS.map((point) => (
          <li key={point.key} className="flex items-start gap-3 p-4">
            <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-control bg-lavender/60 text-ink dark:bg-lavender/15 dark:text-white">
              <Icon name={point.icon} className="size-4" />
            </span>
            <div>
              <p className="text-sm font-medium text-ink dark:text-white">
                {t(`points.${point.key}.title`)}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {t(`points.${point.key}.body`)}
              </p>
            </div>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
        <a
          href={`/${locale}/terms`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 font-medium underline underline-offset-4 hover:no-underline"
        >
          {t('readTerms')}
          <Icon name="external-link" className="size-3.5" />
        </a>
        <a
          href={`/${locale}/privacy`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 font-medium underline underline-offset-4 hover:no-underline"
        >
          {t('readPrivacy')}
          <Icon name="external-link" className="size-3.5" />
        </a>
      </div>

      <label className="flex cursor-pointer items-start gap-3 rounded-tile border border-black/10 p-4 text-sm dark:border-white/15">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(event) => onAccepted(event.target.checked)}
          className="mt-0.5 size-4 shrink-0 accent-ink dark:accent-white"
        />
        <span className="text-ink dark:text-white">
          {t('checkbox')} <span className="text-muted-foreground">{t('checkboxNote')}</span>
        </span>
      </label>
    </div>
  );
}
