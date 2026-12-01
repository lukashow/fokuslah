import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/errors/app.exception';

export interface ScreenPrincipal {
  userId: string;
  authSessionId: string;
  connectionId: string;
  sessionId?: string;
}
export interface ScreenLease {
  /** Start of the current trusted host/share/page generation, not a client timestamp. */
  eligibleSince: Date;
  /** Aborts on loss, suppression, consent revocation, binding or generation change. */
  signal: AbortSignal;
}

/** M7-04 supplies authenticated installation presence, permission, exclusivity, rules,
 * page eligibility and matching surface/generation. A bearer token, connectionId or header
 * alone never makes a screen eligible. No client-supplied test switch or default readiness. */
@Injectable()
export class ScreenBinding {
  acquire(
    _principal: ScreenPrincipal,
    _purpose: 'start' | 'resume' | 'upload',
  ): ScreenLease | null {
    return null;
  }

  require(
    userId: string,
    authSessionId: string | undefined,
    connectionId: string | undefined,
    sessionId: string | undefined,
    purpose: 'start' | 'resume' | 'upload',
  ): ScreenLease {
    if (!authSessionId || !connectionId) throw new AppException('SESSION_NOT_HOST');
    const lease = this.acquire({ userId, authSessionId, connectionId, sessionId }, purpose);
    if (!lease || lease.signal.aborted) throw new AppException('FORBIDDEN');
    return lease;
  }
}
