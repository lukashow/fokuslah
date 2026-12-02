'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { userKeys } from '@/features/users/hooks';
import { useScreenPreferences } from '../api/screen-checks';
import { PillButton, Surface } from '@/components/design';
import { SettingsSection } from '@/components/layout/settings-section';
import { notifyScreenStop } from '../screen-consent';
import { EnrichmentSettings } from './enrichment-settings';
export function ScreenSettings() {
  const t = useTranslations('screen'),
    prefs = useScreenPreferences(),
    q = useQueryClient();
  const [busy, setBusy] = useState(false),
    [failed, setFailed] = useState(false);
  const revoke = async () => {
    notifyScreenStop();
    setBusy(true);
    setFailed(false);
    try {
      const r = await api.DELETE('/users/me/consents/{type}', {
        params: { path: { type: 'SCREEN_MONITORING' } },
      });
      if (r.error) throw r.error;
      await q.invalidateQueries({ queryKey: userKeys.preferences });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <SettingsSection title={t('settings.title')} description={t('consent.explain')}>
      <Surface className="grid justify-items-start gap-3">
        {prefs.isPending ? (
          <p role="status">{t('loading')}</p>
        ) : prefs.isError ? (
          <PillButton onClick={() => void prefs.refetch()}>{t('retry')}</PillButton>
        ) : prefs.data.screenConsentAt ? (
          <PillButton disabled={busy} variant="outline" onClick={() => void revoke()}>
            {t('settings.revoke')}
          </PillButton>
        ) : (
          <p>{t('settings.off')}</p>
        )}
        {failed && <p role="alert">{t('settings.revokeError')}</p>}
        {prefs.isSuccess && (
          <EnrichmentSettings granted={Boolean(prefs.data.browserEnrichmentConsentAt)} />
        )}
      </Surface>
    </SettingsSection>
  );
}
