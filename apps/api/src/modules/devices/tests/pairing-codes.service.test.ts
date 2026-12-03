import { describe, expect, it, vi } from 'vitest';
import type { ModuleRef } from '@nestjs/core';
import {
  CROCKFORD_BASE32_ALPHABET,
  PAIRING_CODE_LENGTH,
  PAIRING_CODE_TTL_SECONDS,
} from '@fokuslah/shared';
import { FakeClock } from '../../../common/clock/clock';
import type { CurrentUser } from '../../../common/auth/current-user.decorator';
import type { RealtimeEmitter } from '../../../infrastructure/realtime/realtime-emitter';
import { PairingCodesService } from '../pairing-codes.service';
import type { PairingCodesRepository } from '../pairing-codes.repository';

const now = new Date('2026-12-03T10:00:00Z');
const sessionId = '5145ac7d-bcc9-4d85-bfd5-f83fe1d08a86';
const deviceId = '6145ac7d-bcc9-4d85-bfd5-f83fe1d08a86';

const webUser: CurrentUser = {
  id: 'user-a',
  role: 'USER',
  status: 'ACTIVE',
  authSessionId: 'auth-web',
  clientType: 'WEB',
};

const androidUser: CurrentUser = {
  id: 'user-a',
  role: 'USER',
  status: 'ACTIVE',
  authSessionId: 'auth-android',
  clientType: 'ANDROID',
};

function setup() {
  const clock = new FakeClock(now);
  const tx = {};
  const repo = {
    withOwner: vi.fn((_owner: string, work: (cx: typeof tx) => Promise<unknown>) => work(tx)),
    activeSession: vi.fn(),
    createLockdownCode: vi.fn(),
    claimLockdownCode: vi.fn(),
  };
  const realtime = { toUser: vi.fn() };
  const enforcementState = { refresh: vi.fn().mockResolvedValue(undefined) };
  const moduleRef = { get: vi.fn().mockReturnValue(enforcementState) };
  const service = new PairingCodesService(
    repo as unknown as PairingCodesRepository,
    realtime as unknown as RealtimeEmitter,
    clock,
    moduleRef as unknown as ModuleRef,
  );
  return { repo, realtime, enforcementState, service };
}

describe('PairingCodesService (BR-PAIR-01/02/05)', () => {
  it('generates an 8-char Crockford Base32 code, stores only its hash, and returns fokuslah://lockdown url', async () => {
    const { repo, service } = setup();
    const expectedExpiry = new Date(now.getTime() + PAIRING_CODE_TTL_SECONDS * 1000);
    repo.activeSession.mockResolvedValue({ id: sessionId });
    repo.createLockdownCode.mockResolvedValue({
      id: 'code-1',
      expiresAt: expectedExpiry,
      focusSessionId: sessionId,
    });

    const result = await service.create(webUser, {
      purpose: 'ANDROID_LOCKDOWN',
      focusSessionId: sessionId,
    });

    expect(result.code).toHaveLength(PAIRING_CODE_LENGTH);
    for (const ch of result.code) {
      expect(CROCKFORD_BASE32_ALPHABET).toContain(ch);
    }
    expect(result.url).toBe(`fokuslah://lockdown?code=${result.code}`);
    expect(result.expiresAt).toEqual(expectedExpiry);
    const saved = repo.createLockdownCode.mock.calls[0]?.[1] as { codeHash: string };
    expect(saved.codeHash).toHaveLength(64);
    expect(saved.codeHash).not.toBe(result.code);
  });

  it('rejects missing or inactive focus sessions with SESSION_NOT_FOUND', async () => {
    const { repo, service } = setup();
    repo.activeSession.mockResolvedValue(null);
    await expect(
      service.create(webUser, { purpose: 'ANDROID_LOCKDOWN', focusSessionId: sessionId }),
    ).rejects.toMatchObject({ code: 'SESSION_NOT_FOUND' });
  });

  it('returns 410 PAIRING_CODE_INVALID for malformed, expired or consumed codes', async () => {
    const { repo, service } = setup();
    await expect(service.claim(androidUser, { code: 'BAD!' })).rejects.toMatchObject({
      code: 'PAIRING_CODE_INVALID',
    });
    expect(repo.claimLockdownCode).not.toHaveBeenCalled();

    repo.claimLockdownCode.mockResolvedValue({ kind: 'invalid' });
    await expect(service.claim(androidUser, { code: 'abcd-1234' })).rejects.toMatchObject({
      code: 'PAIRING_CODE_INVALID',
    });
  });

  it('returns 403 PAIRING_ACCOUNT_MISMATCH when another user claims the code (AC-DEV-03)', async () => {
    const { repo, service } = setup();
    repo.claimLockdownCode.mockResolvedValue({ kind: 'mismatch' });
    await expect(service.claim(androidUser, { code: 'ABCD1234' })).rejects.toMatchObject({
      code: 'PAIRING_ACCOUNT_MISMATCH',
    });
  });

  it('triggers immediate enforcement refresh and emits pairing:claimed on valid claim', async () => {
    const { repo, realtime, enforcementState, service } = setup();
    const device = { id: deviceId, type: 'ANDROID', platform: 'ANDROID', name: 'Pixel' };
    repo.claimLockdownCode.mockResolvedValue({
      kind: 'claimed',
      device,
      focusSessionId: sessionId,
    });

    const returned = await service.claim(androidUser, { code: 'abcd-1234' });
    expect(returned).toEqual(device);
    expect(enforcementState.refresh).toHaveBeenCalledWith('user-a');
    expect(realtime.toUser).toHaveBeenCalledWith('user-a', 'pairing:claimed', {
      purpose: 'ANDROID_LOCKDOWN',
      deviceId,
      focusSessionId: sessionId,
    });
  });
});
