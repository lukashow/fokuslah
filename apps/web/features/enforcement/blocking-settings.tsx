'use client';
import { useTranslations } from 'next-intl';
import { useCatalogOwner } from '@/lib/catalog-query';
import { Failure, Loading, SessionPending } from '@/components/catalog/presentation';
import { SettingsSection } from '@/components/layout/settings-section';
import { hasErrorCode } from '@fokuslah/sdk';
import { useBlockingSettings, useLiveBlockingSettings } from './blocking-api';
import { PolicySettings } from './policy-settings';
import { UnlockSettings } from './unlock-settings';
import { RegistrationStatus } from './registration-status';
import { BlockingLists } from './lists';
import { BlockingPrivacySettings } from './consent-settings';

function OwnerSettings() {
  const t = useTranslations('blocking');
  const access = useBlockingSettings();
  useLiveBlockingSettings();
  // The public flag controls discovery. Only the guarded API can authorize
  // mounting any editor (some underlying M4 endpoints also exist without M7).
  if (access.isError)
    return hasErrorCode(access.error, 'FEATURE_DISABLED') ? (
      <p role="status">{t('unavailable')}</p>
    ) : (
      <Failure error={access.error} retry={() => void access.refetch()} />
    );
  if (!access.isSuccess) return <Loading />;
  return (
    <SettingsSection title={t('title')} description={t('intro')}>
      <div className="grid gap-4 lg:grid-cols-2">
        <PolicySettings />
        <RegistrationStatus />
      </div>
      <BlockingLists />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <UnlockSettings />
        <BlockingPrivacySettings />
      </div>
    </SettingsSection>
  );
}
export function BlockingSettings() {
  const owner = useCatalogOwner();
  return owner ? <OwnerSettings key={owner} /> : <SessionPending />;
}
