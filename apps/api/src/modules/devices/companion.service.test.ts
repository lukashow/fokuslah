import { describe, expect, it, vi } from 'vitest';
import type { ModuleRef } from '@nestjs/core';
import {
  COMPANION_BIND_WINDOW_MINUTES,
  COMPANION_MAX_HOURS,
  COMPANION_OFFER_TTL_SECONDS,
} from '@fokuslah/shared';
import { FakeClock } from '../../common/clock/clock';
import type { CurrentUser } from '../../common/auth/current-user.decorator';
import type { RealtimeEmitter } from '../../infrastructure/realtime/realtime-emitter';
import type { AuthTokenService } from '../auth/auth-token.service';
import type { PushSender } from '../notifications/push-sender';
import type { CompanionRepository, CompanionSessionState } from './companion.repository';
import { CompanionService } from './companion.service';

const now = new Date('2026-12-02T08:00:00.000Z');
const user: CurrentUser = {
  id: 'user-1',
  role: 'USER',
  status: 'ACTIVE',
  authSessionId: 'android-session',
  clientType: 'ANDROID',
};
const session = (overrides: Partial<CompanionSessionState> = {}): CompanionSessionState => ({
  id: 'companion-1',
  userId: 'user-1',
  focusSessionId: 'focus-1',
  deviceId: 'device-1',
  expiresAt: new Date(now.getTime() + 60_000),
  revokedAt: null,
  deviceActive: true,
  ...overrides,
});

function setup(
  repo: Partial<Record<keyof CompanionRepository, unknown>> = {},
  pushSender?: Partial<PushSender>,
) {
  const repository = {
    companionSession: vi.fn().mockResolvedValue(session()),
    activeSession: vi.fn().mockResolvedValue({ id: 'focus-1', hostConnectionId: 'host-socket' }),
    revokeCompanion: vi.fn().mockResolvedValue(undefined),
    expireOffers: vi.fn().mockResolvedValue([]),
    ...repo,
  } as unknown as CompanionRepository;
  const realtime = {
    toConnection: vi.fn(),
    toUserClients: vi.fn(),
    toCompanion: vi.fn(),
    disconnectSession: vi.fn(),
    companionConnected: vi.fn().mockResolvedValue(true),
  } as unknown as RealtimeEmitter;
  const tokens = {
    signCompanionToken: vi.fn((_user, _session, expiresAt: Date) => ({
      accessToken: 'companion-token',
      accessTokenExpiresAt: expiresAt,
    })),
  } as unknown as AuthTokenService;
  const moduleRef = pushSender
    ? ({ get: vi.fn().mockReturnValue(pushSender) } as unknown as ModuleRef)
    : undefined;
  const service = new CompanionService(repository, realtime, tokens, new FakeClock(now), moduleRef);
  return { service, repository, realtime, tokens };
}

describe('CompanionService.authorize', () => {
  it('accepts a valid bound companion and reports its session', async () => {
    expect(await setup().service.authorize('user-1', 'companion-1')).toEqual({
      sessionId: 'focus-1',
    });
  });

  it('rejects revoked, expired and foreign companions', async () => {
    for (const row of [
      session({ revokedAt: now }),
      session({ expiresAt: now }),
      session({ userId: 'someone-else' }),
    ]) {
      const { service } = setup({ companionSession: vi.fn().mockResolvedValue(row) });
      expect(await service.authorize('user-1', 'companion-1')).toBeNull();
    }
  });

  it('revokes a companion whose phone was removed or whose session ended (FR-DEV-07, BR-PAIR-03)', async () => {
    const removed = setup({
      companionSession: vi.fn().mockResolvedValue(session({ deviceActive: false })),
    });
    expect(await removed.service.authorize('user-1', 'companion-1')).toBeNull();
    expect(removed.repository.revokeCompanion).toHaveBeenCalledWith('companion-1', now);

    const ended = setup({ activeSession: vi.fn().mockResolvedValue(undefined) });
    expect(await ended.service.authorize('user-1', 'companion-1')).toBeNull();
    expect(ended.repository.revokeCompanion).toHaveBeenCalled();
  });
});

describe('CompanionService.canAddress', () => {
  it('lets only the session host address a bound companion', async () => {
    const { service } = setup();
    expect(await service.canAddress('user-1', 'host-socket', 'companion-1')).toBe(true);
    expect(await service.canAddress('user-1', 'other-tab', 'companion-1')).toBe(false);
    expect(await service.canAddress('user-1', 'host-socket', 'companion-1', 'focus-2')).toBe(false);
  });

  it('lets any of the user web sockets address an unbound companion, without a session id', async () => {
    const { service } = setup({
      companionSession: vi.fn().mockResolvedValue(session({ focusSessionId: null })),
    });
    expect(await service.canAddress('user-1', 'prepare-tab', 'companion-1')).toBe(true);
    expect(await service.canAddress('user-1', 'prepare-tab', 'companion-1', 'focus-1')).toBe(false);
    expect(await service.canAddress('user-2', 'prepare-tab', 'companion-1')).toBe(false);
  });
});

describe('CompanionService.relaySignal', () => {
  const signal = {
    sessionId: 'focus-1',
    at: 1,
    handState: 'IDLE' as const,
    phoneDetected: null,
    handCheck: 'PASS' as const,
    fps: 10,
  };

  it('delivers to the host connection only, tagged with the companion id', async () => {
    const { service, realtime } = setup();
    expect(await service.relaySignal('user-1', 'companion-1', signal)).toBe(true);
    expect(realtime.toConnection).toHaveBeenCalledWith('host-socket', 'companion:signal', {
      ...signal,
      companionId: 'companion-1',
    });
  });

  it('drops signals for another session or from a removed phone', async () => {
    expect(
      await setup().service.relaySignal('user-1', 'companion-1', {
        ...signal,
        sessionId: 'focus-2',
      }),
    ).toBe(false);
    const removed = setup({
      companionSession: vi.fn().mockResolvedValue(session({ deviceActive: false })),
    });
    expect(await removed.service.relaySignal('user-1', 'companion-1', signal)).toBe(false);
  });
});

describe('CompanionService.acceptOffer', () => {
  it('issues a token for COMPANION_MAX_HOURS but limits an unbound row to the bind window', async () => {
    const createCompanionSession = vi.fn().mockResolvedValue(session({ id: 'companion-9' }));
    const { service } = setup({
      androidDevice: vi.fn().mockResolvedValue({ id: 'device-1' }),
      acceptOffer: vi.fn().mockResolvedValue({
        id: 'offer-1',
        userId: 'user-1',
        focusSessionId: null,
        closedReason: 'ACCEPTED',
        acceptedByDeviceId: 'device-1',
      }),
      createCompanionSession,
    });
    const claim = await service.acceptOffer(user, 'offer-1');
    expect(claim.sessionId).toBeNull();
    expect(claim.expiresAt.getTime()).toBe(now.getTime() + COMPANION_MAX_HOURS * 3_600_000);
    expect(createCompanionSession).toHaveBeenCalledWith(
      expect.objectContaining({
        expiresAt: new Date(now.getTime() + COMPANION_BIND_WINDOW_MINUTES * 60_000),
      }),
    );
  });
});

describe('CompanionService FCM data delivery (BR-PAIR-06, FR-AND-09)', () => {
  it('sends high-priority companion:offer and companion:offer-closed data messages', async () => {
    const expiresAt = new Date(now.getTime() + COMPANION_OFFER_TTL_SECONDS * 1000);
    const sendData = vi.fn().mockResolvedValue(undefined);
    const { service } = setup(
      {
        createOffer: vi.fn().mockResolvedValue({
          offer: {
            id: 'offer-2',
            userId: 'user-1',
            focusSessionId: 'focus-1',
            expiresAt,
            acceptedByDeviceId: null,
            acceptedAt: null,
            closedReason: null,
            createdAt: now,
          },
          superseded: [
            {
              id: 'offer-1',
              userId: 'user-1',
              focusSessionId: null,
              expiresAt: now,
              acceptedByDeviceId: null,
              acceptedAt: null,
              closedReason: 'SUPERSEDED',
              createdAt: now,
            },
          ],
        }),
      },
      { sendData },
    );

    await service.createOffer({ ...user, clientType: 'WEB' }, { focusSessionId: 'focus-1' });
    await Promise.resolve();

    expect(sendData).toHaveBeenCalledWith('user-1', {
      type: 'companion:offer-closed',
      offerId: 'offer-1',
      reason: 'SUPERSEDED',
    });
    expect(sendData).toHaveBeenCalledWith('user-1', {
      type: 'companion:offer',
      offerId: 'offer-2',
      expiresAt: expiresAt.toISOString(),
      focusSessionId: 'focus-1',
    });
  });

  it('does not fail offer creation when FCM push throws', async () => {
    const expiresAt = new Date(now.getTime() + COMPANION_OFFER_TTL_SECONDS * 1000);
    const sendData = vi.fn().mockRejectedValue(new Error('fcm unavailable'));
    const { service } = setup(
      {
        createOffer: vi.fn().mockResolvedValue({
          offer: {
            id: 'offer-3',
            userId: 'user-1',
            focusSessionId: null,
            expiresAt,
            acceptedByDeviceId: null,
            acceptedAt: null,
            closedReason: null,
            createdAt: now,
          },
          superseded: [],
        }),
      },
      { sendData },
    );

    const created = await service.createOffer({ ...user, clientType: 'WEB' }, {});
    expect(created.id).toBe('offer-3');
  });

  it('sends companion:offer-closed FCM data on accept, cancel, and expiry', async () => {
    const sendData = vi.fn().mockResolvedValue(undefined);
    const futureExpiry = new Date(now.getTime() + 60_000);
    const { service } = setup(
      {
        androidDevice: vi.fn().mockResolvedValue({ id: 'dev-1' }),
        acceptOffer: vi.fn().mockResolvedValue({
          id: 'offer-accept',
          userId: 'user-1',
          focusSessionId: 'focus-1',
          expiresAt: futureExpiry,
          acceptedByDeviceId: 'dev-1',
          acceptedAt: now,
          closedReason: 'ACCEPTED',
          createdAt: now,
        }),
        createCompanionSession: vi.fn().mockResolvedValue(session({ id: 'companion-10' })),
        cancelOffer: vi.fn().mockResolvedValue({
          id: 'offer-cancel',
          userId: 'user-1',
          focusSessionId: null,
          expiresAt: futureExpiry,
          acceptedByDeviceId: null,
          acceptedAt: null,
          closedReason: 'CANCELLED',
          createdAt: now,
        }),
        expireOffers: vi.fn().mockResolvedValue([
          {
            id: 'offer-expired',
            userId: 'user-1',
            focusSessionId: null,
            expiresAt: now,
            acceptedByDeviceId: null,
            acceptedAt: null,
            closedReason: 'EXPIRED',
            createdAt: now,
          },
        ]),
      },
      { sendData },
    );

    await service.acceptOffer({ ...user, clientType: 'ANDROID' }, 'offer-accept');
    await service.cancelOffer(user, 'offer-cancel');
    await service.expireOffers();
    await Promise.resolve();

    expect(sendData).toHaveBeenCalledWith('user-1', {
      type: 'companion:offer-closed',
      offerId: 'offer-accept',
      reason: 'ACCEPTED',
      deviceId: 'dev-1',
    });
    expect(sendData).toHaveBeenCalledWith('user-1', {
      type: 'companion:offer-closed',
      offerId: 'offer-cancel',
      reason: 'CANCELLED',
    });
    expect(sendData).toHaveBeenCalledWith('user-1', {
      type: 'companion:offer-closed',
      offerId: 'offer-expired',
      reason: 'EXPIRED',
    });
  });
});
