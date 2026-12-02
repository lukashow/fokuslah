import type { createApiClient } from '@fokuslah/sdk';
import type { Device, RegisterDeviceInput } from '@fokuslah/schemas';
import { getInstallationId, type LocalStorageArea } from './installation-id';

interface RegistrationBrowser {
  storage: { local: LocalStorageArea };
  runtime: { getManifest(): { version: string } };
}

/**
 * Post-login boundary for the privileged background. Pass its authenticated SDK
 * client (null while signed out) and the build target, not page/UA-derived data.
 * Login UI, runtime startup and socket readiness are separate M7-03 concerns.
 */
export async function registerSignedInBrowser(
  client: ReturnType<typeof createApiClient> | null,
  browser: RegistrationBrowser,
  identity: Pick<RegisterDeviceInput, 'platform' | 'name'>,
): Promise<Device | null> {
  if (!client) return null;
  const installationId = await getInstallationId(browser.storage.local);
  const { data, error } = await client.POST('/devices', {
    headers: { 'X-Client-Type': 'EXTENSION' },
    body: {
      type: 'BROWSER_EXTENSION',
      platform: identity.platform,
      name: identity.name,
      appVersion: browser.runtime.getManifest().version,
      installationId,
    },
  });
  if (error) throw error;
  if (!data) throw new Error('Registration response missing.');
  return data;
}
