import { describe, expect, it, vi } from 'vitest';
import { COMPANION_BIND_WINDOW_MINUTES, COMPANION_MAX_HOURS } from '@fokuslah/shared';
import { FakeClock } from '../../common/clock/clock';
import type { CurrentUser } from '../../common/auth/current-user.decorator';
import type { RealtimeEmitter } from '../../infrastructure/realtime/realtime-emitter';
import type { AuthTokenService } from '../auth/auth-token.service';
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

function setup(repo: Partial<Record<keyof CompanionRepository, unknown>> = {}) {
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
  const service = new CompanionService(repository, realtime, tokens, new FakeClock(now));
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
