import { DEVICE_NAME_MAX } from '@fokuslah/shared';
import { describe, expect, it } from 'vitest';
import {
  DevicePresenceEventSchema,
  DeviceSchema,
  DeviceWithPresenceSchema,
  RegisterDeviceSchema,
  UpdateDeviceSchema,
} from './device.schema';

const id = 'ee0e7b74-6ccd-4b4a-92bc-0a0d9a2ea967';
const registration = {
  type: 'BROWSER_EXTENSION' as const,
  platform: 'CHROME' as const,
  installationId: id,
  name: 'Desktop browser',
  appVersion: '1.0.0',
};

const androidRegistration = {
  type: 'ANDROID' as const,
  platform: 'ANDROID' as const,
  installationId: id,
  name: 'Pixel 9',
  appVersion: '1.0.0',
  osVersion: 'Android 15',
};

describe('FR-DEV-05: browser registration contract', () => {
  it.each(['CHROME', 'FIREFOX'] as const)(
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

  it('rejects extra fields on a browser extension registration', () => {
    for (const extra of [
      { userId: id },
      { authSessionId: id },
      { fcmToken: 'private' },
      { capabilities: ['WEB_BLOCKING'] },
      { online: true },
      { osVersion: 'Android 15' },
    ]) {
      expect(RegisterDeviceSchema.safeParse({ ...registration, ...extra }).success).toBe(false);
    }
  });
});

describe('FR-DEV-04: Android registration contract', () => {
  it('accepts an Android registration with osVersion and optional fcmToken', () => {
    expect(RegisterDeviceSchema.parse(androidRegistration)).toEqual(androidRegistration);
    const withFcm = { ...androidRegistration, fcmToken: 'fcm-token-123' };
    expect(RegisterDeviceSchema.parse(withFcm)).toEqual(withFcm);
  });

  it('requires osVersion for Android', () => {
    const { osVersion: _, ...noOs } = androidRegistration;
    expect(RegisterDeviceSchema.safeParse(noOs).success).toBe(false);
  });

  it('rejects Android type with browser platform', () => {
    expect(
      RegisterDeviceSchema.safeParse({ ...androidRegistration, platform: 'CHROME' }).success,
    ).toBe(false);
  });

  it('rejects browser type with Android platform', () => {
    expect(
      RegisterDeviceSchema.safeParse({ ...registration, platform: 'ANDROID' }).success,
    ).toBe(false);
  });
});

describe('UpdateDeviceSchema', () => {
  it('accepts partial updates', () => {
    expect(UpdateDeviceSchema.parse({ name: 'New name' })).toEqual({ name: 'New name' });
    expect(UpdateDeviceSchema.parse({ fcmToken: 'tok' })).toEqual({ fcmToken: 'tok' });
    expect(UpdateDeviceSchema.parse({ appVersion: '2.0' })).toEqual({ appVersion: '2.0' });
  });

  it('rejects an empty update', () => {
    expect(UpdateDeviceSchema.safeParse({}).success).toBe(false);
  });
});

it('serializes a registered device with UTC timestamps and without internal bindings', () => {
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
  for (const privateField of ['installationId', 'userId', 'authSessionId', 'fcmToken']) {
    expect(DeviceSchema.safeParse({ ...row, [privateField]: id }).success).toBe(false);
  }
});

it('DeviceWithPresenceSchema includes online status', () => {
  const now = new Date('2026-12-02T02:00:00.000Z');
  const row = {
    id,
    type: 'ANDROID',
    platform: 'ANDROID',
    name: 'Pixel 9',
    appVersion: '1.0.0',
    capabilities: [],
    lastSeenAt: now,
    revokedAt: null,
    createdAt: now,
    updatedAt: now,
    online: true,
  };
  const parsed = DeviceWithPresenceSchema.parse(row);
  expect(parsed.online).toBe(true);
});

it('DevicePresenceEventSchema validates presence events', () => {
  const now = new Date('2026-12-02T02:00:00.000Z');
  expect(
    DevicePresenceEventSchema.parse({ deviceId: id, online: true, lastSeenAt: now }),
  ).toEqual({ deviceId: id, online: true, lastSeenAt: now.toISOString() });
});
