import { Injectable } from '@nestjs/common';
import type { RecordInterceptsInput } from '@fokuslah/schemas';
import { CLIENT_EVENT_FUTURE_SKEW_MS, normalizeRegistrableDomain } from '@fokuslah/shared';
import { Clock } from '../../common/clock/clock';
import { AppException } from '../../common/errors/app.exception';
import { EnforcementWritesRepository } from './enforcement-writes.repository';
import { insertBrowserIntercept } from './enforcement-intercept.repository';

@Injectable()
export class EnforcementInterceptsService {
  constructor(
    private readonly repo: EnforcementWritesRepository,
    private readonly clock: Clock,
  ) {}

  record(userId: string, input: RecordInterceptsInput) {
    const events = input.events
      .map((event) => {
        if (event.platform !== 'WEB') throw new AppException('FEATURE_DISABLED');
        // Parse only canonical domain signals. Never accept a URL then strip forgotten private parts.
        const target = normalizeRegistrableDomain(event.target);
        const observed = Date.parse(event.occurredAt);
        if (!target || target !== event.target || !Number.isFinite(observed))
          throw new AppException('VALIDATION_FAILED');
        return { id: event.id, target, observed };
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
        if (await insertBrowserIntercept(tx, userId, session.id, event.id, event.target, at, now))
          accepted++;
      }
      return { accepted };
    });
  }
}
