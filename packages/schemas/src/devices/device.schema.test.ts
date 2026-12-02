import { DEVICE_NAME_MAX } from '@fokuslah/shared';
import { describe, expect, it } from 'vitest';
import { DeviceSchema, RegisterDeviceSchema } from './device.schema';

const id = 'ee0e7b74-6ccd-4b4a-92bc-0a0d9a2ea967';
const registration = {
  type: 'BROWSER_EXTENSION',
  platform: 'CHROME',
  installationId: id,
  name: 'Desktop browser',
  appVersion: '1.0.0',
};

describe('FR-DEV-05: browser registration contract', () => {
  it.each(['CHROME', 'FIREFOX'])(
    'accepts a %s installation without client-supplied authority',
    (platform) => {
      const input = { ...registration, platform, name: ' My browser ', appVersion: ' 1.0.0 ' };
      expect(RegisterDeviceSchema.parse(input)).toEqual({
        ...registration,
        platform,
        name: 'My browser',
      });
    },
  );

  it('requires a UUID, a nonblank version and a name within the domain limit', () => {
    for (const invalid of [
      { installationId: undefined },
      { installationId: 'not-a-uuid' },
      { name: ' ' },
      { name: 'a'.repeat(DEVICE_NAME_MAX + 1) },
      { appVersion: ' ' },
    ]) {
      expect(RegisterDeviceSchema.safeParse({ ...registration, ...invalid }).success).toBe(false);
    }
    expect(
      RegisterDeviceSchema.safeParse({ ...registration, name: 'a'.repeat(DEVICE_NAME_MAX) })
        .success,
    ).toBe(true);
  });

  it('rejects Android input and any attempt to set identity, capabilities, or status', () => {
    for (const extra of [
      { type: 'ANDROID' },
      { platform: 'ANDROID' },
      { userId: id },
      { authSessionId: id },
      { fcmToken: 'private' },
      { capabilities: ['WEB_BLOCKING'] },
      { online: true },
    ]) {
      expect(RegisterDeviceSchema.safeParse({ ...registration, ...extra }).success).toBe(false);
    }
  });
});

it('serializes a registered device with UTC timestamps and without internal bindings or presence', () => {
  const now = new Date('2026-12-02T02:00:00.000Z');
  const row = {
    id,
    type: 'BROWSER_EXTENSION',
    platform: 'FIREFOX',
    name: 'My browser',
    appVersion: '1.0.0',
    capabilities: ['WEB_BLOCKING'],
    lastSeenAt: now,
    revokedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  expect(DeviceSchema.parse(row)).toEqual({
    ...row,
    lastSeenAt: now.toISOString(),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  });
  for (const privateField of ['installationId', 'userId', 'authSessionId', 'fcmToken', 'online']) {
    expect(DeviceSchema.safeParse({ ...row, [privateField]: id }).success).toBe(false);
  }
});
