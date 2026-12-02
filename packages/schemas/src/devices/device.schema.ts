import {
  DEVICE_CAPABILITIES,
  DEVICE_NAME_MAX,
  DEVICE_PLATFORMS,
  DEVICE_TYPES,
} from '@fokuslah/shared';
import { z } from 'zod';
import { isoDateTime } from '../common/iso-datetime';

const deviceType = z.enum(DEVICE_TYPES);
const platform = z.enum(DEVICE_PLATFORMS);
const name = z.string().trim().min(1).max(DEVICE_NAME_MAX);
const appVersion = z.string().trim().min(1);

// Android joins this same endpoint in M8-02; an extension cannot claim an Android type.
export const RegisterDeviceSchema = z
  .strictObject({
    type: deviceType.extract(['BROWSER_EXTENSION']),
    platform: platform.extract(['CHROME', 'FIREFOX']),
    installationId: z.uuid().describe('Stable UUID generated and stored by this installation.'),
    name,
    appVersion,
  })
  .meta({ id: 'RegisterDevice' });

/** The registered resource, not presence, SCREEN readiness or an enforcement acknowledgment. */
export const DeviceSchema = z
  .strictObject({
    id: z.uuid(),
    type: deviceType,
    platform,
    name,
    appVersion,
    capabilities: z.array(z.enum(DEVICE_CAPABILITIES)),
    lastSeenAt: isoDateTime(),
    revokedAt: isoDateTime().nullable(),
    createdAt: isoDateTime(),
    updatedAt: isoDateTime(),
  })
  .meta({ id: 'Device' });

export type RegisterDeviceInput = z.output<typeof RegisterDeviceSchema>;
export type Device = z.output<typeof DeviceSchema>;

/** Settings shows registrations, not presence, permission, or enforcement readiness. */
export const BrowserInstallationSchema = DeviceSchema.pick({ id: true, name: true }).extend({
  platform: RegisterDeviceSchema.shape.platform,
});
export const BrowserInstallationsSchema = z.array(BrowserInstallationSchema);
