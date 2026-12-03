import { Inject, Injectable, Optional } from '@nestjs/common';
import type { RecordInterceptsInput } from '@fokuslah/schemas';
import { CLIENT_EVENT_FUTURE_SKEW_MS, normalizeRegistrableDomain } from '@fokuslah/shared';
import { Clock } from '../../common/clock/clock';
import { AppException } from '../../common/errors/app.exception';
import { API_ENV, type ApiEnv } from '../../config/env';
import { EnforcementWritesRepository } from './enforcement-writes.repository';
import {
  insertBrowserIntercept,
  insertEnforcementIntercept,
} from './enforcement-intercept.repository';

const ANDROID_PACKAGE_RE = /^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)*$/;

@Injectable()
export class EnforcementInterceptsService {
  constructor(
    private readonly repo: EnforcementWritesRepository,
    private readonly clock: Clock,
    @Optional()
    @Inject(API_ENV)
    private readonly env?: Pick<ApiEnv, 'FEATURE_BROWSER_ENFORCEMENT' | 'FEATURE_ENFORCEMENT'>,
  ) {}

  record(userId: string, input: RecordInterceptsInput, clientType?: string) {
    const browserEnabled = this.env ? Boolean(this.env.FEATURE_BROWSER_ENFORCEMENT) : true;
    const androidEnabled = Boolean(this.env?.FEATURE_ENFORCEMENT);
    const events = input.events
      .map((event) => {
        const observed = Date.parse(event.occurredAt);
        if (!Number.isFinite(observed)) throw new AppException('VALIDATION_FAILED');
        if (event.platform === 'WEB') {
          if (!browserEnabled) throw new AppException('FEATURE_DISABLED');
          if (clientType && clientType !== 'EXTENSION') throw new AppException('FORBIDDEN');
          // Parse only canonical domain signals. Never accept a URL then strip forgotten private parts.
          const target = normalizeRegistrableDomain(event.target);
          if (!target || target !== event.target) throw new AppException('VALIDATION_FAILED');
          return { id: event.id, platform: 'WEB' as const, target, observed };
        }
        if (event.platform === 'ANDROID') {
          if (!androidEnabled) throw new AppException('FEATURE_DISABLED');
          if (clientType && clientType !== 'ANDROID') throw new AppException('FORBIDDEN');
          if (!ANDROID_PACKAGE_RE.test(event.target)) throw new AppException('VALIDATION_FAILED');
          return { id: event.id, platform: 'ANDROID' as const, target: event.target, observed };
        }
        throw new AppException('FEATURE_DISABLED');
      })
      .sort((a, b) => a.observed - b.observed);
    return this.repo.withOwner(userId, async (tx) => {
      const session = await this.repo.activeSession(tx, userId);
      if (!session) return { accepted: 0 };
      const now = this.clock.now();
      let accepted = 0;
      for (const event of events) {
        const at = new Date(
          Math.max(
            +session.startedAt,
            Math.min(+now + CLIENT_EVENT_FUTURE_SKEW_MS, event.observed),
          ),
        );
        const inserted =
          event.platform === 'WEB'
            ? await insertBrowserIntercept(tx, userId, session.id, event.id, event.target, at, now)
            : await insertEnforcementIntercept(
                tx,
                userId,
                session.id,
                event.id,
                'ANDROID',
                'BLOCKED_APP',
                event.target,
                at,
                now,
              );
        if (inserted) accepted++;
      }
      return { accepted };
    });
  }
}
