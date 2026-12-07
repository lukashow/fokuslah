'use client';

import { useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import { APP_ROUTES } from '@fokuslah/shared';
import { BrandLogo } from '@/components/layout/brand-logo';
import { PillButton } from '@/components/design';
import { cn } from '@fokuslah/ui/lib/utils';
import { ONBOARDING_SCREEN_COUNT } from './types';

/** Thin segmented progress + the only chrome the wizard keeps. */
export function OnboardingHeader({ index, onBack }: { index: number; onBack: () => void }) {
  const t = useTranslations('onboarding');
  return (
    <header className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <BrandLogo href={APP_ROUTES.DASHBOARD} name={t('brand')} size="sm" />
        <div className="flex items-center gap-2">
          {index > 0 ? (
            <PillButton variant="ghost" size="sm" onClick={onBack} className="-mr-1">
              <Icon name="arrow-left" className="size-3.5" />
              {t('back')}
            </PillButton>
          ) : null}
          <span className="text-xs font-medium tabular-nums text-muted-foreground">
            {index + 1} / {ONBOARDING_SCREEN_COUNT}
          </span>
        </div>
      </div>
      <div
        role="progressbar"
        aria-label={t('progressLabel')}
        aria-valuemin={1}
        aria-valuemax={ONBOARDING_SCREEN_COUNT}
        aria-valuenow={index + 1}
        className="flex gap-1.5"
      >
        {Array.from({ length: ONBOARDING_SCREEN_COUNT }, (_, segment) => (
          <span
            key={segment}
            className={cn(
              'h-1 flex-1 rounded-full transition-colors duration-200',
              segment <= index ? 'bg-ink dark:bg-white' : 'bg-black/10 dark:bg-white/15',
            )}
          />
        ))}
      </div>
      <p aria-live="polite" className="sr-only">
        {t('stepAnnounce', { step: index + 1, total: ONBOARDING_SCREEN_COUNT })}
      </p>
    </header>
  );
}
