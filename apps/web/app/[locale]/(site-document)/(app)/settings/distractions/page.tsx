import { notFound } from 'next/navigation';
import { BlockingSettings } from '@/features/enforcement/blocking-settings';
import { SettingsShell } from '@/components/layout/settings-shell';
import { isBrowserEnforcementEnabled } from '@/lib/env';

/**
 * App & website blocking: the distraction-site blocklist / allowlist with the
 * enforcement policy, registration, unlock and consent settings in one
 * section, under the standard settings section chrome.
 */
export default function Page() {
  if (!isBrowserEnforcementEnabled()) notFound();
  return (
    <SettingsShell>
      <BlockingSettings />
    </SettingsShell>
  );
}
