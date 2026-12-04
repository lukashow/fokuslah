'use client';
import { useTranslations } from 'next-intl';
import { WEB_STRATEGIES } from '@fokuslah/shared';
import { hasErrorCode } from '@fokuslah/sdk';
import { Failure, Loading } from '@/components/catalog/presentation';
import { CheckboxItem, Surface } from '@/components/design';
import { useGoalsQuery } from '@/features/users/hooks';
import { isAndroidEnforcementEnabled } from '@/lib/env';
import { useBlockingSettings, useSaveBlockingSettings } from './blocking-api';

export function PolicySettings() {
  const t = useTranslations('blocking'),
    settings = useBlockingSettings(),
    goals = useGoalsQuery(),
    save = useSaveBlockingSettings();
  if (settings.isError || goals.isError)
    return (
      <Failure
        error={settings.error ?? goals.error}
        retry={() => {
          void settings.refetch();
          void goals.refetch();
        }}
      />
    );
  if (!settings.data || !goals.data) return <Loading />;
  const {
    focusModeEnabled,
    dailyAccountabilityEnabled,
    webStrategy,
    androidFocusEnabled,
    androidDailyEnabled,
    suppressNotifications,
  } = settings.data;
  const showAndroidPolicy = isAndroidEnforcementEnabled() && androidFocusEnabled !== undefined;
  const missing = goals.data.daily === null;
  return (
    <Surface className="grid gap-4">
      <h2 className="text-lg font-medium tracking-tight">{t('policy')}</h2>
      <fieldset disabled={save.isPending} className="grid gap-2">
        <legend className="sr-only">{t('policy')}</legend>
        <CheckboxItem
          checked={focusModeEnabled}
          label={t('focus')}
          onCheckedChange={(checked) => save.mutate({ focusModeEnabled: checked })}
        />
        <CheckboxItem
          checked={dailyAccountabilityEnabled}
          label={t('daily')}
          disabled={missing && !dailyAccountabilityEnabled}
          aria-describedby={missing ? 'daily-prerequisite' : undefined}
          onCheckedChange={(checked) => save.mutate({ dailyAccountabilityEnabled: checked })}
        />
        {missing && (
          <p className="text-sm" id="daily-prerequisite">
            {t('prerequisite')}
          </p>
        )}
        <fieldset className="mt-2 grid gap-2">
          <legend className="font-semibold">{t('strategy')}</legend>
          {WEB_STRATEGIES.map((s) => (
            <label key={s} className="flex items-center gap-2">
              <input
                type="radio"
                name="webStrategy"
                value={s}
                checked={webStrategy === s}
                onChange={() => save.mutate({ webStrategy: s })}
              />
              {t(s === 'BLOCKLIST' ? 'blocklist' : 'allowlist')}
            </label>
          ))}
        </fieldset>
        {showAndroidPolicy ? (
          <fieldset className="mt-4 grid gap-2 border-t border-black/10 pt-4 dark:border-white/10">
            <legend className="font-semibold">{t('androidPolicy')}</legend>
            <CheckboxItem
              checked={Boolean(androidFocusEnabled)}
              label={t('androidFocus')}
              onCheckedChange={(checked) => save.mutate({ androidFocusEnabled: checked })}
            />
            <CheckboxItem
              checked={Boolean(androidDailyEnabled)}
              label={t('androidDaily')}
              disabled={missing && !androidDailyEnabled}
              aria-describedby={missing ? 'daily-prerequisite' : undefined}
              onCheckedChange={(checked) => save.mutate({ androidDailyEnabled: checked })}
            />
            <CheckboxItem
              checked={Boolean(suppressNotifications)}
              label={t('suppressNotifications')}
              onCheckedChange={(checked) => save.mutate({ suppressNotifications: checked })}
            />
          </fieldset>
        ) : null}
      </fieldset>
      {save.isError &&
        (hasErrorCode(save.error, 'ENFORCEMENT_DAILY_GOAL_REQUIRED') ? (
          <p role="alert">{t('prerequisite')}</p>
        ) : (
          <Failure error={save.error} />
        ))}
    </Surface>
  );
}
