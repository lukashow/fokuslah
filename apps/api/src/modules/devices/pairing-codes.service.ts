import { createHash, randomBytes } from 'node:crypto';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import {
  buildLockdownDeepLink,
  encodePairingCode,
  normalizePairingCode,
  PAIRING_CODE_LENGTH,
  PAIRING_CODE_TTL_SECONDS,
} from '@fokuslah/shared';
import type { ClaimPairingCodeInput, CreatePairingCodeInput } from '@fokuslah/schemas';
import { Clock } from '../../common/clock/clock';
import type { CurrentUser } from '../../common/auth/current-user.decorator';
import { AppException } from '../../common/errors/app.exception';
import { RealtimeEmitter } from '../../infrastructure/realtime/realtime-emitter';
import { EnforcementStateService } from '../enforcement/enforcement-state.service';
import { PairingCodesRepository } from './pairing-codes.repository';

function hashPairingCode(normalized: string): string {
  return createHash('sha256').update(normalized).digest('hex');
}

/** Manual Android lockdown pairing codes (BR-PAIR-01, BR-PAIR-02, BR-PAIR-05, AC-DEV-01..03, 05, 07). */
@Injectable()
export class PairingCodesService {
  private readonly logger = new Logger(PairingCodesService.name);

  constructor(
    private readonly repo: PairingCodesRepository,
    private readonly realtime: RealtimeEmitter,
    private readonly clock: Clock,
    @Optional() private readonly moduleRef?: ModuleRef,
  ) {}

  async create(user: CurrentUser, input: CreatePairingCodeInput) {
    const now = this.clock.now();
    const expiresAt = new Date(now.getTime() + PAIRING_CODE_TTL_SECONDS * 1000);
    const code = encodePairingCode(randomBytes(PAIRING_CODE_LENGTH));
    const codeHash = hashPairingCode(code);

    const created = await this.repo.withOwner(user.id, async (tx) => {
      const session = await this.repo.activeSession(tx, user.id, input.focusSessionId);
      if (!session) throw new AppException('SESSION_NOT_FOUND');
      return this.repo.createLockdownCode(tx, {
        userId: user.id,
        codeHash,
        focusSessionId: session.id,
        expiresAt,
        now,
      });
    });

    return {
      code,
      url: buildLockdownDeepLink(code),
      expiresAt: created.expiresAt,
    };
  }

  async claim(user: CurrentUser, input: ClaimPairingCodeInput) {
    const normalized = normalizePairingCode(input.code);
    if (!normalized) throw new AppException('PAIRING_CODE_INVALID');
    const now = this.clock.now();
    const result = await this.repo.claimLockdownCode(
      hashPairingCode(normalized),
      user.id,
      user.authSessionId,
      now,
    );

    if (result.kind === 'invalid') throw new AppException('PAIRING_CODE_INVALID');
    if (result.kind === 'mismatch') throw new AppException('PAIRING_ACCOUNT_MISMATCH');
    if (result.kind === 'no_device') throw new AppException('DEVICE_NOT_FOUND');

    // BR-PAIR-05: force an immediate enforcement-state sync and notify user clients.
    try {
      const stateService = this.moduleRef?.get(EnforcementStateService, { strict: false });
      if (stateService) {
        await stateService.refresh(user.id);
      }
    } catch {
      this.logger.warn('Forced enforcement refresh after lockdown claim failed');
    }

    this.realtime.toUser(user.id, 'pairing:claimed', {
      purpose: 'ANDROID_LOCKDOWN',
      deviceId: result.device.id,
      focusSessionId: result.focusSessionId,
    });

    return result.device;
  }
}
