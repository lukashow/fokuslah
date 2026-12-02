import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { isReviewedTabContext } from '@fokuslah/shared';
import { type CurrentUser } from '../../common/auth/current-user.decorator';
import { Clock } from '../../common/clock/clock';
import { AppException } from '../../common/errors/app.exception';
import { API_ENV, type ApiEnv } from '../../config/env';
import { ScreenAiService } from '../../infrastructure/ai/screen-ai.service';
import type { QuotaTx } from '../../infrastructure/ai/quota.repository';
import { ScreenBinding } from './screen-binding';
import { ScreenChecksRepository } from './screen-checks.repository';

@Injectable()
export class ScreenChecksService {
  constructor(
    private readonly repository: ScreenChecksRepository,
    private readonly binding: ScreenBinding,
    private readonly ai: ScreenAiService,
    private readonly clock: Clock,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  async check(
    user: CurrentUser,
    connectionId: string | undefined,
    sessionId: string,
    capturedAt: Date,
    image: Buffer,
    caller: AbortSignal,
  ) {
    const owner = user.id;
    const read = (tx?: QuotaTx) => this.repository.snapshot(owner, sessionId, connectionId, tx);
    const s = await read();
    const lease = await this.binding.require(
      owner,
      user.authSessionId,
      connectionId,
      sessionId,
      'upload',
    );
    try {
      const signal = AbortSignal.any([caller, lease.signal]);
      const received = this.clock.now();
      // Clamp per BR-GEN-02; reject evidence from an earlier consent, phase or share.
      const checkedAt = new Date(Math.min(Math.max(+capturedAt, +s.startedAt), +received + 5000));
      const current = async (state: typeof s) => {
        if (
          (lease.recheck && !(await lease.recheck())) ||
          signal.aborted ||
          +capturedAt < Math.max(state.since, +lease.eligibleSince) ||
          (state.latest && +state.latest >= +checkedAt) ||
          state.since !== s.since ||
          state.revision !== s.revision
        )
          throw new AppException('SESSION_INVALID_TRANSITION');
      };
      await current(s);
      const id = randomUUID();
      let enriched = false;
      const { classification, quota } = await this.ai.classify(
        owner,
        { context: s.context, image, signal },
        {
          beforeDispatch: async () => {
            const state = await read();
            await current(state);
            if (
              !s.enrichmentGrant ||
              state.enrichmentGrant !== s.enrichmentGrant ||
              !lease.contextForCheck ||
              (this.env.AI_PROVIDER !== 'mock' && !this.env.AI_PROVIDER_RETENTION_VERIFIED)
            )
              return;
            // No tab metadata is accepted from the HTTP caller. Only ask for it on
            // an eligible, metered fresh check; omit on missing or ambiguous proof.
            const context = await lease.contextForCheck();
            const latest = await read();
            await current(latest);
            if (latest.enrichmentGrant !== s.enrichmentGrant || !isReviewedTabContext(context))
              return;
            enriched = true;
            return context;
          },
          commit: async (tx, classification) => {
            const locked = await read(tx);
            await current(locked);
            if (enriched && locked.enrichmentGrant !== s.enrichmentGrant)
              throw new AppException('SESSION_INVALID_TRANSITION');
            const now = this.clock.now();
            await this.repository.save(tx, {
              id,
              sessionId,
              userId: owner,
              checkedAt,
              ...classification,
              latencyMs: Math.max(0, +now - +received),
              provider: this.env.AI_PROVIDER ?? 'mock',
              model:
                this.env.AI_PROVIDER === 'mock'
                  ? 'mock'
                  : (this.env.AI_MODEL_SCREEN ?? 'unconfigured'),
              createdAt: now,
            });
            if ((lease.recheck && !(await lease.recheck())) || signal.aborted)
              throw new AppException('SESSION_INVALID_TRANSITION');
          },
        },
      );
      return {
        revision: s.revision,
        id,
        checkedAt,
        relevance: classification.relevance,
        category: classification.category,
        confidence: classification.confidence,
        quota,
      };
    } finally {
      lease.release?.();
    }
  }

  history(userId: string, sessionId: string) {
    return this.repository.history(userId, sessionId);
  }
  async status(userId: string) {
    const at = this.clock.now();
    const [quota, resetsAt] = await Promise.all([
      this.ai.status(userId, at),
      this.repository.resetsAt(userId, at),
    ]);
    return { usedToday: quota.used, limit: quota.limit, resetsAt };
  }
}
