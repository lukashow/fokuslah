'use client';
import { useTranslations } from 'next-intl';
import { ANDROID_NOTIFICATION_SUPPRESSION_MODES, WEB_STRATEGIES } from '@fokuslah/shared';
import { hasErrorCode } from '@fokuslah/sdk';
import { Failure, Loading, rowClass } from '@/components/catalog/presentation';
import { Surface } from '@/components/design';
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
    notificationSuppressionMode,
  } = settings.data;
  const showAndroidPolicy = isAndroidEnforcementEnabled() && androidFocusEnabled !== undefined;
  const missing = goals.data.daily === null;
  return (
    <Surface className="grid gap-4">
      <h2 className="text-xl font-semibold">{t('policy')}</h2>
      <fieldset disabled={save.isPending} className="grid gap-2">
        <legend className="sr-only">{t('policy')}</legend>
        <label className={rowClass}>
          <span>{t('focus')}</span>
          <input
            type="checkbox"
            checked={focusModeEnabled}
            onChange={(e) => save.mutate({ focusModeEnabled: e.target.checked })}
          />
        </label>
        <label className={rowClass}>
          <span>{t('daily')}</span>
          <input
            type="checkbox"
            disabled={missing && !dailyAccountabilityEnabled}
            aria-describedby={missing ? 'daily-prerequisite' : undefined}
            checked={dailyAccountabilityEnabled}
            onChange={(e) => save.mutate({ dailyAccountabilityEnabled: e.target.checked })}
          />
        </label>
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
            <label className={rowClass}>
              <span>{t('androidFocus')}</span>
              <input
                type="checkbox"
                checked={Boolean(androidFocusEnabled)}
                onChange={(e) => save.mutate({ androidFocusEnabled: e.target.checked })}
              />
            </label>
            <label className={rowClass}>
              <span>{t('androidDaily')}</span>
              <input
                type="checkbox"
                disabled={missing && !androidDailyEnabled}
                aria-describedby={missing ? 'daily-prerequisite' : undefined}
                checked={Boolean(androidDailyEnabled)}
                onChange={(e) => save.mutate({ androidDailyEnabled: e.target.checked })}
              />
            </label>
            <label className={rowClass}>
              <span>{t('suppressNotifications')}</span>
              <input
                type="checkbox"
                checked={Boolean(suppressNotifications)}
                onChange={(e) => save.mutate({ suppressNotifications: e.target.checked })}
              />
            </label>
            {suppressNotifications ? (
              <fieldset className="mt-1 grid gap-1.5 pl-2">
                <legend className="text-sm font-medium">{t('notificationSuppressionMode')}</legend>
                {ANDROID_NOTIFICATION_SUPPRESSION_MODES.map((mode) => (
                  <label key={mode} className="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name="androidNotificationSuppressionMode"
                      value={mode}
                      checked={(notificationSuppressionMode ?? 'BLOCKED_APPS') === mode}
                      onChange={() => save.mutate({ notificationSuppressionMode: mode })}
                    />
                    {t(
                      mode === 'BLOCKED_APPS'
                        ? 'notificationSuppressionBlockedOnly'
                        : 'notificationSuppressionAllNonExempt',
                    )}
                  </label>
                ))}
              </fieldset>
            ) : null}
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
