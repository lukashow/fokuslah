import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { computeEnforcementState, ENFORCEMENT_REFRESH_MINUTES } from '@fokuslah/shared';
import type { EnforcementState } from '@fokuslah/schemas';
import { Clock } from '../../common/clock/clock';
import { AppException } from '../../common/errors/app.exception';
import { API_ENV, type ApiEnv } from '../../config/env';
import { RealtimeEmitter } from '../../infrastructure/realtime/realtime-emitter';
import { EnforcementStateReader } from './enforcement-state.reader';
import { EnforcementVersions } from './enforcement-versions';
import { EnforcementRefreshQueue } from './enforcement-refresh.queue';

@Injectable()
export class EnforcementStateService {
  private readonly logger = new Logger(EnforcementStateService.name);
  constructor(
    @Inject(API_ENV) private readonly env: ApiEnv,
    private readonly reader: EnforcementStateReader,
    private readonly leases: EnforcementVersions,
    private readonly queue: EnforcementRefreshQueue,
    private readonly realtime: RealtimeEmitter,
    private readonly clock: Clock,
  ) {}
  currentVersion(owner: string) {
    return this.leases.current(owner);
  }
  get(owner: string) {
    return this.compute(owner, false);
  }
  refresh(owner: string) {
    return this.compute(owner, true);
  }
  /** Hook for existing modules: never fail a committed focus/goal change because a push failed. */
  async changed(owner: string) {
    if (!this.env.FEATURE_BROWSER_ENFORCEMENT) return;
    try {
      await this.refresh(owner);
    } catch {
      this.logger.warn('Enforcement refresh deferred; existing lease will expire');
    }
  }
  private async compute(owner: string, force: boolean): Promise<EnforcementState> {
    if (!this.env.FEATURE_BROWSER_ENFORCEMENT) throw new AppException('FEATURE_DISABLED');
    for (;;) {
      const prior = await this.leases.read(owner);
      const now = this.clock.now();
      const input = await this.reader.read(owner, now);
      const version = Math.max((prior?.version ?? 0) + 1, +now);
      const state = computeEnforcementState({ ...input, version }, now);
      // Only the digest and lease metadata enter Redis, never the list of domains.
      const signature = createHash('sha256')
        .update(
          JSON.stringify([
            state.focusLock,
            state.dailyLock,
            state.web,
            state.unlock,
            input.daily.nextMidnight,
          ]),
        )
        .digest('hex');
      if (
        !force &&
        prior?.signature === signature &&
        (!prior.due || prior.due > +now) &&
        Date.parse(prior.validUntil) > +now
      )
        return {
          ...state,
          version: prior.version,
          computedAt: prior.computedAt,
          validUntil: prior.validUntil,
        };
      const boundaries: number[] = [];
      if (state.focusLock.active) boundaries.push(+now + ENFORCEMENT_REFRESH_MINUTES * 60_000);
      if (input.settings.dailyAccountabilityEnabled) boundaries.push(+input.daily.nextMidnight);
      if (state.unlock) boundaries.push(Date.parse(state.unlock.endsAt));
      const due = boundaries.length ? Math.min(...boundaries) : 0;
      if (
        !(await this.leases.issue(owner, prior?.version ?? 0, {
          version,
          signature,
          computedAt: state.computedAt,
          validUntil: state.validUntil,
          due,
        }))
      )
        continue;
      this.realtime.toEnforcementBrowser(owner, state);
      if (due) await this.queue.schedule(owner, due);
      return state;
    }
  }
}
