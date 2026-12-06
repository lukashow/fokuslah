'use client';
import { useTranslations } from 'next-intl';
import { ANDROID_NOTIFICATION_SUPPRESSION_MODES, WEB_STRATEGIES } from '@fokuslah/shared';
import { hasErrorCode } from '@fokuslah/sdk';
import { Failure, Loading } from '@/components/catalog/presentation';
import { CheckboxItem, RadioItem, Surface } from '@/components/design';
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
      <h2 className="text-lg font-medium tracking-tight">{t('policy')}</h2>
      <fieldset disabled={save.isPending} className="grid gap-2">
        <legend className="sr-only">{t('policy')}</legend>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t('policy')}
        </h3>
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
          <p className="px-4 text-sm text-muted-foreground" id="daily-prerequisite">
            {t('prerequisite')}
          </p>
        )}
        <h3 className="mt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t('strategy')}
        </h3>
        {WEB_STRATEGIES.map((s) => (
          <RadioItem
            key={s}
            name="webStrategy"
            value={s}
            checked={webStrategy === s}
            onChange={(value) =>
              save.mutate({ webStrategy: value as (typeof WEB_STRATEGIES)[number] })
            }
            label={t(s === 'BLOCKLIST' ? 'blocklist' : 'allowlist')}
          />
        ))}
        {showAndroidPolicy ? (
          <>
            <h3 className="mt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t('androidPolicy')}
            </h3>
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
            {suppressNotifications ? (
              <>
                <h4 className="mt-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t('notificationSuppressionMode')}
                </h4>
                {ANDROID_NOTIFICATION_SUPPRESSION_MODES.map((mode) => (
                  <RadioItem
                    key={mode}
                    name="androidNotificationSuppressionMode"
                    value={mode}
                    checked={(notificationSuppressionMode ?? 'BLOCKED_APPS') === mode}
                    onChange={(value) =>
                      save.mutate({
                        notificationSuppressionMode:
                          value as (typeof ANDROID_NOTIFICATION_SUPPRESSION_MODES)[number],
                      })
                    }
                    label={t(
                      mode === 'BLOCKED_APPS'
                        ? 'notificationSuppressionBlockedOnly'
                        : 'notificationSuppressionAllNonExempt',
                    )}
                  />
                ))}
              </>
            ) : null}
          </>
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
