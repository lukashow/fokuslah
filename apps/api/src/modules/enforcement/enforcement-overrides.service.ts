import { Injectable } from '@nestjs/common';
import {
  canTemporarilyUnlock,
  EMERGENCY_UNLOCK_DAILY_MAX,
  EMERGENCY_UNLOCK_MINUTES,
  EMERGENCY_UNLOCK_PHRASES,
  TEMP_UNLOCK_MAX_MINUTES,
  type UserRole,
} from '@fokuslah/shared';
import { Clock } from '../../common/clock/clock';
import { AppException } from '../../common/errors/app.exception';
import { EnforcementWritesRepository } from './enforcement-writes.repository';
import {
  emergencyCount,
  insertOverride,
  markAndAuditEmergency,
  overridePreferences,
} from './enforcement-overrides.repository';

@Injectable()
export class EnforcementOverridesService {
  constructor(
    private readonly repo: EnforcementWritesRepository,
    private readonly clock: Clock,
  ) {}

  temporary(userId: string, minutes: number) {
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > TEMP_UNLOCK_MAX_MINUTES)
      throw new AppException('VALIDATION_FAILED');
    return this.repo.withOwner(userId, async (tx) => {
      const session = await this.repo.activeSession(tx, userId);
      if (!session || !canTemporarilyUnlock(session))
        throw new AppException('ENFORCEMENT_UNLOCK_NOT_ALLOWED');
      await insertOverride(tx, userId, session.id, 'TEMPORARY_UNLOCK', this.clock.now(), minutes);
    });
  }

  emergency(userId: string, phrase: string, role: UserRole) {
    return this.repo.withOwner(userId, async (tx) => {
      const { locale, timezone } = await overridePreferences(tx, userId);
      if (
        phrase.trim().toLocaleLowerCase(locale) !==
        EMERGENCY_UNLOCK_PHRASES[locale].toLocaleLowerCase(locale)
      )
        throw new AppException('ENFORCEMENT_PHRASE_MISMATCH');
      const session = await this.repo.activeSession(tx, userId);
      const now = this.clock.now();
      if ((await emergencyCount(tx, userId, timezone, now)) >= EMERGENCY_UNLOCK_DAILY_MAX)
        throw new AppException('ENFORCEMENT_UNLOCK_LIMIT');
      const id = await insertOverride(
        tx,
        userId,
        session?.id ?? null,
        'EMERGENCY_UNLOCK',
        now,
        EMERGENCY_UNLOCK_MINUTES,
      );
      await markAndAuditEmergency(tx, userId, role, id, session?.id ?? null, now);
    });
  }
}
