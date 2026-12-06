import { describe, expect, it, vi } from 'vitest';
import type { ModuleRef } from '@nestjs/core';
import type Redis from 'ioredis';
import {
  ANDROID_APP_RULE_MAX,
  DEFAULT_ANDROID_ENFORCEMENT_SETTINGS,
  DEFAULT_WEB_ENFORCEMENT_SETTINGS,
  ENFORCEMENT_ACK_TIMEOUT_SECONDS,
  type EnforcementInput,
} from '@fokuslah/shared';
import { FakeClock } from '../../../common/clock/clock';
import type { ApiEnv } from '../../../config/env';
import type { RealtimeEmitter } from '../../../infrastructure/realtime/realtime-emitter';
import { NotificationsService } from '../../notifications/notifications.service';
import { PUSH_SENDER } from '../../notifications/push-sender';
import { EnforcementAckService } from '../enforcement-ack.service';
import type { EnforcementAckRepository } from '../enforcement-ack.repository';
import { EnforcementInterceptsService } from '../enforcement-intercepts.service';
import { EnforcementPolicyService } from '../enforcement-policy.service';
import type { EnforcementRefreshQueue } from '../enforcement-refresh.queue';
import type { EnforcementStateReader } from '../enforcement-state.reader';
import { EnforcementStateService } from '../enforcement-state.service';
import type { EnforcementVersions, IssuedLease } from '../enforcement-versions';
import type { EnforcementWritesRepository } from '../enforcement-writes.repository';

const now = new Date('2026-12-03T10:00:00Z');
const midnight = new Date('2026-12-03T16:00:00Z');
const sessionId = '5145ac7d-bcc9-4d85-bfd5-f83fe1d08a86';
const deviceId = '6145ac7d-bcc9-4d85-bfd5-f83fe1d08a86';

describe('Android enforcement policy and rule cap (FR-ENF-12, FEATURE_ENFORCEMENT)', () => {
  it('hides and rejects Android settings and rules when FEATURE_ENFORCEMENT is off', async () => {
    const repo = {
      settings: vi.fn().mockResolvedValue(undefined),
      withOwner: vi.fn(),
      listAndroidRules: vi.fn(),
      replaceAndroidRules: vi.fn(),
    };
    const policy = new EnforcementPolicyService(
      repo as unknown as EnforcementWritesRepository,
      new FakeClock(now),
      { FEATURE_ENFORCEMENT: false },
    );

    expect(await policy.getSettings('u1')).toEqual(DEFAULT_WEB_ENFORCEMENT_SETTINGS);
    expect(() => policy.updateSettings('u1', { androidFocusEnabled: true })).toThrow();
    expect(() => policy.listAndroidRules('u1')).toThrow();
    expect(() => policy.replaceAndroidRules('u1', { rules: [] })).toThrow();
  });

  it('returns Android settings and enforces the 300-rule cap when FEATURE_ENFORCEMENT is on', async () => {
    const tx = {};
    const repo = {
      settings: vi.fn().mockResolvedValue(undefined),
      withOwner: vi.fn((_u: string, fn: (cx: typeof tx) => Promise<unknown>) => fn(tx)),
      listAndroidRules: vi.fn().mockResolvedValue([]),
      replaceAndroidRules: vi.fn().mockResolvedValue([]),
    };
    const policy = new EnforcementPolicyService(
      repo as unknown as EnforcementWritesRepository,
      new FakeClock(now),
      { FEATURE_ENFORCEMENT: true },
    );

    expect(await policy.getSettings('u1')).toEqual({
      ...DEFAULT_WEB_ENFORCEMENT_SETTINGS,
      ...DEFAULT_ANDROID_ENFORCEMENT_SETTINGS,
    });

    const oversized = Array.from({ length: ANDROID_APP_RULE_MAX + 1 }, (_, i) => ({
      packageName: `com.example.app${i}`,
      label: `App ${i}`,
      blockDuringFocus: true,
      blockBeforeDailyGoal: false,
    }));
    expect(() => policy.replaceAndroidRules('u1', { rules: oversized })).toThrowError();
    await policy.replaceAndroidRules('u1', { rules: oversized.slice(0, 2) });
    expect(repo.replaceAndroidRules).toHaveBeenCalledTimes(1);
  });
});

describe('Android enforcement state push, FCM ENFORCEMENT_SYNC, and 10 s ack watchdog (FR-ENF-03, AC-ENF-10)', () => {
  it('emits enforcement:state to Android, pushes FCM ENFORCEMENT_SYNC, and schedules 10 s ack timeout', async () => {
    const input: Omit<EnforcementInput, 'version'> = {
      settings: { ...DEFAULT_WEB_ENFORCEMENT_SETTINGS, focusModeEnabled: true },
      session: { id: sessionId, phase: 'FOCUS', runState: 'RUNNING' },
      daily: { targetMinutes: null, progressMinutes: 0, nextMidnight: midnight },
      targets: [],
      allowedDomains: [],
      overrides: [],
      android: {
        focusEnabled: true,
        dailyEnabled: false,
        suppressNotifications: true,
        notificationSuppressionMode: 'BLOCKED_APPS',
        rules: [
          {
            packageName: 'com.instagram.android',
            blockDuringFocus: true,
            blockBeforeDailyGoal: false,
          },
          {
            packageName: 'com.google.android.dialer',
            blockDuringFocus: true,
            blockBeforeDailyGoal: false,
          },
        ],
        systemCritical: ['com.google.android.dialer'],
      },
    };
    let lease: IssuedLease | null = null;
    const versions = {
      read: vi.fn(async () => lease),
      current: vi.fn(async () => lease?.version ?? 0),
      issue: vi.fn(async (_o: string, expected: number, next: IssuedLease) => {
        if ((lease?.version ?? 0) !== expected) return false;
        lease = next;
        return true;
      }),
    };
    const reader = { read: vi.fn(async () => input) };
    const queue = { schedule: vi.fn(), scheduleAckTimeout: vi.fn() };
    const realtime = { toEnforcementBrowser: vi.fn(), toEnforcementAndroid: vi.fn() };
    const pushSender = { sendData: vi.fn().mockResolvedValue(undefined) };
    const moduleRef = {
      get: vi.fn((token: unknown) => (token === PUSH_SENDER ? pushSender : undefined)),
    };

    const service = new EnforcementStateService(
      { FEATURE_BROWSER_ENFORCEMENT: false, FEATURE_ENFORCEMENT: true } as ApiEnv,
      reader as unknown as EnforcementStateReader,
      versions as unknown as EnforcementVersions,
      queue as unknown as EnforcementRefreshQueue,
      realtime as unknown as RealtimeEmitter,
      new FakeClock(now),
      moduleRef as unknown as ModuleRef,
    );

    const state = await service.refresh('u1');
    expect(state.android.active).toBe(true);
    expect(state.android.blockedPackages).toEqual(['com.instagram.android']);
    expect(state.android.notificationSuppressionMode).toBe('BLOCKED_APPS');
    expect(realtime.toEnforcementBrowser).not.toHaveBeenCalled();
    expect(realtime.toEnforcementAndroid).toHaveBeenCalledWith('u1', state);
    expect(pushSender.sendData).toHaveBeenCalledWith('u1', {
      type: 'ENFORCEMENT_SYNC',
      version: String(state.version),
    });
    expect(queue.scheduleAckTimeout).toHaveBeenCalledWith(
      'u1',
      sessionId,
      state.version,
      ENFORCEMENT_ACK_TIMEOUT_SECONDS * 1000,
    );
  });

  it('AC-ENF-10: emits LOCKDOWN_FAILED notification and host warning when Android ack is missing after 10 s', async () => {
    const version = 1000;
    const repo = {
      findBoundBrowser: vi.fn(),
      findBoundAndroid: vi.fn(),
      activeAndroidDevices: vi.fn().mockResolvedValue([
        { id: deviceId, name: 'Pixel 9' },
        { id: '7145ac7d-bcc9-4d85-bfd5-f83fe1d08a86', name: 'Acked Phone' },
      ]),
    };
    const redis = {
      eval: vi.fn(),
      hgetall: vi.fn(async (key: string) => {
        if (key.includes('lease')) {
          return { version: String(version), validUntilMs: String(now.getTime() + 60_000) };
        }
        if (key.endsWith('7145ac7d-bcc9-4d85-bfd5-f83fe1d08a86')) {
          return { version: String(version), applied: 'true' };
        }
        return {};
      }),
    };
    const emitter = { toEnforcementHost: vi.fn() };
    const notifications = { notify: vi.fn().mockResolvedValue({ created: true }) };
    const moduleRef = {
      get: vi.fn((token: unknown) => (token === NotificationsService ? notifications : undefined)),
    };

    const ackService = new EnforcementAckService(
      repo as unknown as EnforcementAckRepository,
      redis as unknown as Redis,
      { FEATURE_BROWSER_ENFORCEMENT: false, FEATURE_ENFORCEMENT: true } as ApiEnv,
      emitter as unknown as RealtimeEmitter,
      new FakeClock(now),
      moduleRef as unknown as ModuleRef,
    );

    await ackService.handleAckTimeout('u1', sessionId, version);

    expect(emitter.toEnforcementHost).toHaveBeenCalledTimes(1);
    expect(emitter.toEnforcementHost).toHaveBeenCalledWith('u1', {
      deviceId,
      version,
      applied: false,
      at: now.toISOString(),
    });
    expect(notifications.notify).toHaveBeenCalledTimes(1);
    expect(notifications.notify).toHaveBeenCalledWith({
      userId: 'u1',
      type: 'LOCKDOWN_FAILED',
      params: { sessionId, deviceId, deviceName: 'Pixel 9' },
    });
  });

  it('enforces clientType and feature-flag isolation on POST /enforcement/intercepts', () => {
    const repo = { withOwner: vi.fn() } as unknown as EnforcementWritesRepository;
    const androidOnly = new EnforcementInterceptsService(repo, new FakeClock(now), {
      FEATURE_BROWSER_ENFORCEMENT: false,
      FEATURE_ENFORCEMENT: true,
    });
    const webEvent = {
      events: [
        {
          id: '1145ac7d-bcc9-4d85-bfd5-f83fe1d08a86',
          occurredAt: now.toISOString(),
          platform: 'WEB' as const,
          target: 'youtube.com',
        },
      ],
    };
    const androidEvent = {
      events: [
        {
          id: '2145ac7d-bcc9-4d85-bfd5-f83fe1d08a86',
          occurredAt: now.toISOString(),
          platform: 'ANDROID' as const,
          target: 'com.instagram.android',
        },
      ],
    };

    expect(() => androidOnly.record('u1', webEvent, 'ANDROID')).toThrowError();
    expect(() => androidOnly.record('u1', androidEvent, 'EXTENSION')).toThrowError();

    const both = new EnforcementInterceptsService(repo, new FakeClock(now), {
      FEATURE_BROWSER_ENFORCEMENT: true,
      FEATURE_ENFORCEMENT: true,
    });
    expect(() => both.record('u1', webEvent, 'ANDROID')).toThrowError();
    expect(() => both.record('u1', androidEvent, 'EXTENSION')).toThrowError();
  });
});
