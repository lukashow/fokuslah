import {
  DEVICE_CAPABILITIES,
  DEVICE_NAME_MAX,
  DEVICE_PLATFORMS,
  DEVICE_TYPES,
  FCM_TOKEN_MAX,
} from '@fokuslah/shared';
import { z } from 'zod';
import { isoDateTime } from '../common/iso-datetime';

const deviceType = z.enum(DEVICE_TYPES);
const platform = z.enum(DEVICE_PLATFORMS);
const name = z.string().trim().min(1).max(DEVICE_NAME_MAX);
const appVersion = z.string().trim().min(1);
const fcmToken = z.string().trim().min(1).max(FCM_TOKEN_MAX);

const installationId = z.uuid().describe('Stable UUID generated and stored by this installation.');

const RegisterBrowserExtensionSchema = z.strictObject({
  type: deviceType.extract(['BROWSER_EXTENSION']),
  platform: platform.extract(['CHROME', 'FIREFOX']),
  installationId,
  name,
  appVersion,
});

const RegisterAndroidDeviceSchema = z.strictObject({
  type: deviceType.extract(['ANDROID']),
  platform: platform.extract(['ANDROID']),
  installationId,
  name,
  appVersion,
  osVersion: z.string().trim().min(1),
  fcmToken: fcmToken.optional(),
});

export const RegisterDeviceSchema = z
  .discriminatedUnion('type', [RegisterBrowserExtensionSchema, RegisterAndroidDeviceSchema])
  .meta({ id: 'RegisterDevice' });

export const UpdateDeviceSchema = z
  .strictObject({
    name: name.optional(),
    fcmToken: fcmToken.optional(),
    appVersion: appVersion.optional(),
  })
  .check(
    (ctx) => {
      if (ctx.value.name === undefined && ctx.value.fcmToken === undefined && ctx.value.appVersion === undefined) {
        ctx.issues.push({ code: 'custom', message: 'At least one field is required', input: ctx.value });
      }
    },
  )
  .meta({ id: 'UpdateDevice' });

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

export const DeviceWithPresenceSchema = DeviceSchema.extend({
  online: z.boolean(),
}).meta({ id: 'DeviceWithPresence' });

export const DevicePresenceEventSchema = z.strictObject({
  deviceId: z.uuid(),
  online: z.boolean(),
  lastSeenAt: isoDateTime(),
});

export type RegisterDeviceInput = z.output<typeof RegisterDeviceSchema>;
export type UpdateDeviceInput = z.output<typeof UpdateDeviceSchema>;
export type Device = z.output<typeof DeviceSchema>;
export type DeviceWithPresence = z.output<typeof DeviceWithPresenceSchema>;

/** Settings shows registrations (not permission or enforcement readiness); presence is included. */
export const BrowserInstallationSchema = DeviceSchema.pick({
  id: true,
  name: true,
  appVersion: true,
  lastSeenAt: true,
}).extend({
  platform: RegisterBrowserExtensionSchema.shape.platform,
  online: z.boolean(),
});
export const BrowserInstallationsSchema = z.array(BrowserInstallationSchema);
