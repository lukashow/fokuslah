import { describe, expect, it } from 'vitest';
import { computeEnforcementState, DEFAULT_WEB_ENFORCEMENT_SETTINGS } from '@fokuslah/shared';
import {
  CreateWebAllowlistEntrySchema,
  EmergencyUnlockSchema,
  RecordInterceptsSchema,
  TemporaryUnlockSchema,
  UpdateEnforcementSettingsSchema,
  WebAllowlistEntrySchema,
} from './requests.schema';
import {
  EnforcementAckSchema,
  EnforcementDeviceStatusSchema,
  EnforcementStateSchema,
} from './state.schema';

const id = '5145ac7d-bcc9-4d85-bfd5-f83fe1d08a86';
const at = new Date('2026-12-01T00:00:00Z');
describe('M7-01 enforcement contracts', () => {
  it('settings reject empty, unknown or malformed fields while accepting browser and Android flags', () => {
    for (const v of [
      {},
      { focusModeEnabled: 1 },
      { webStrategy: 'OFF' },
      { androidFocusEnabled: 'yes' },
      { userId: id, focusModeEnabled: true },
    ]) {
      expect(UpdateEnforcementSettingsSchema.safeParse(v).success).toBe(false);
    }
    expect(UpdateEnforcementSettingsSchema.parse({ webStrategy: 'ALLOWLIST' })).toEqual({
      webStrategy: 'ALLOWLIST',
    });
    expect(
      UpdateEnforcementSettingsSchema.parse({
        androidFocusEnabled: true,
        androidDailyEnabled: false,
        suppressNotifications: true,
        notificationSuppressionMode: 'ALL_NON_EXEMPT',
      }),
    ).toEqual({
      androidFocusEnabled: true,
      androidDailyEnabled: false,
      suppressNotifications: true,
      notificationSuppressionMode: 'ALL_NON_EXEMPT',
    });
    expect(
      UpdateEnforcementSettingsSchema.safeParse({
        notificationSuppressionMode: 'INVALID',
      }).success,
    ).toBe(false);
  });
  it('accepts user-authored allowlist entries and serializes server dates', () => {
    expect(
      CreateWebAllowlistEntrySchema.safeParse({ domain: 'https://www.example.co.uk/class' })
        .success,
    ).toBe(true);
    expect(
      CreateWebAllowlistEntrySchema.safeParse({ domain: 'https://private:secret@example.com' })
        .success,
    ).toBe(false);
    expect(
      WebAllowlistEntrySchema.parse({
        id,
        presetId: null,
        domain: 'example.co.uk',
        createdAt: at,
        updatedAt: at,
      }).createdAt,
    ).toBe(at.toISOString());
  });
  it('only accepts the minimum intercept fields, not browsing context or paths', () => {
    const e = { id, occurredAt: at.toISOString(), platform: 'WEB', target: 'example.com' };
    const ok = (changes: Record<string, unknown>) =>
      RecordInterceptsSchema.safeParse({ events: [{ ...e, ...changes }] }).success;
    expect(ok({})).toBe(true);
    for (const target of [
      'https://example.com/private',
      'example.com/a',
      'secret.example.com',
      'example.com?q=x',
      'user@example.com',
    ]) {
      expect(ok({ target })).toBe(false);
    }
    expect(ok({ title: 'Private page' })).toBe(false);
    expect(ok({ platform: 'ANDROID', target: 'com.example.app' })).toBe(true);
    expect(ok({ platform: 'ANDROID', target: 'app/notification/content' })).toBe(false);
  });
  it('uses strict bounded unlock requests with no caller-supplied ownership', () => {
    for (const minutes of [0, 16, 1.5])
      expect(TemporaryUnlockSchema.safeParse({ minutes }).success).toBe(false);
    expect(TemporaryUnlockSchema.parse({ minutes: 15 })).toEqual({ minutes: 15 });
    expect(EmergencyUnlockSchema.safeParse({ phrase: '  ' }).success).toBe(false);
    expect(EmergencyUnlockSchema.safeParse({ phrase: 'test', userId: id }).success).toBe(false);
  });
  it('passes the same ISO-string wire shape to sockets and REST without exposing private inputs', () => {
    const s = computeEnforcementState(
      {
        version: 1,
        settings: DEFAULT_WEB_ENFORCEMENT_SETTINGS,
        session: null,
        overrides: [],
        targets: [],
        allowedDomains: [],
        daily: {
          progressMinutes: 0,
          targetMinutes: null,
          nextMidnight: new Date('2026-12-02T00:00:00Z'),
        },
      },
      at,
    );
    expect(EnforcementStateSchema.parse(s)).toEqual(s);
    const ack = { deviceId: id, version: 1, applied: false };
    expect(EnforcementAckSchema.parse({ ...ack, error: 'RULES_ERROR' }).applied).toBe(false);
    expect(
      EnforcementDeviceStatusSchema.safeParse({ ...ack, at: at.toISOString(), error: 'private' })
        .success,
    ).toBe(false);
    expect(EnforcementDeviceStatusSchema.parse({ ...ack, at: at.toISOString() })).toMatchObject(
      ack,
    );
  });
});
