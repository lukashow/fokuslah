import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import {
  computeEnforcementState,
  ENFORCEMENT_ACK_TIMEOUT_SECONDS,
  ENFORCEMENT_REFRESH_MINUTES,
} from '@fokuslah/shared';
import type { EnforcementState } from '@fokuslah/schemas';
import { Clock } from '../../common/clock/clock';
import { AppException } from '../../common/errors/app.exception';
import { API_ENV, type ApiEnv } from '../../config/env';
import { RealtimeEmitter } from '../../infrastructure/realtime/realtime-emitter';
import { PUSH_SENDER, type PushSender } from '../notifications/push-sender';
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
    @Optional() private readonly moduleRef?: ModuleRef,
  ) {}
  private get anyEnabled(): boolean {
    return Boolean(this.env.FEATURE_BROWSER_ENFORCEMENT || this.env.FEATURE_ENFORCEMENT);
  }
  currentVersion(owner: string) {
    return this.leases.current(owner);
  }
  get(owner: string, androidOnly = false) {
    return this.compute(owner, false, androidOnly);
  }
  refresh(owner: string, androidOnly = false) {
    return this.compute(owner, true, androidOnly);
  }
  /** Hook for existing modules: never fail a committed focus/goal change because a push failed. */
  async changed(owner: string) {
    if (!this.anyEnabled) return;
    try {
      await this.refresh(owner);
    } catch {
      this.logger.warn('Enforcement refresh deferred; existing lease will expire');
    }
  }
  private async compute(
    owner: string,
    force: boolean,
    androidOnly: boolean,
  ): Promise<EnforcementState> {
    if (!this.anyEnabled) throw new AppException('FEATURE_DISABLED');
    for (;;) {
      const prior = await this.leases.read(owner);
      const now = this.clock.now();
      const input = await this.reader.read(owner, now, Boolean(this.env.FEATURE_ENFORCEMENT));
      const version = Math.max((prior?.version ?? 0) + 1, +now);
      // A browser-only lock must not enter Android's offline policy as a phone Focus Mode opt-in.
      const androidState = this.env.FEATURE_ENFORCEMENT
        ? computeEnforcementState(
            { ...input, settings: { ...input.settings, focusModeEnabled: false }, version },
            now,
          )
        : undefined;
      const state =
        this.env.FEATURE_BROWSER_ENFORCEMENT || !androidState
          ? computeEnforcementState({ ...input, version }, now)
          : androidState;
      const result = androidOnly && androidState ? androidState : state;
      // Only the digest and lease metadata enter Redis, never the list of domains or packages.
      const signature = createHash('sha256')
        .update(
          JSON.stringify([
            state.focusLock,
            state.dailyLock,
            state.web,
            state.android,
            androidState?.focusLock,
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
          ...result,
          version: prior.version,
          computedAt: prior.computedAt,
          // Only Android focus has a rolling boundary; don't shorten a phone-only
          // daily or idle lease to the browser Focus Mode's rolling deadline.
          validUntil:
            result === androidState && result !== state && !result.focusLock.active
              ? result.validUntil
              : prior.validUntil,
        };
      const boundaries: number[] = [];
      if (state.focusLock.active) boundaries.push(+now + ENFORCEMENT_REFRESH_MINUTES * 60_000);
      if (input.settings.dailyAccountabilityEnabled || input.android?.dailyEnabled)
        boundaries.push(+input.daily.nextMidnight);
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
      if (this.env.FEATURE_BROWSER_ENFORCEMENT) {
        this.realtime.toEnforcementBrowser(owner, state);
      }
      if (androidState) {
        this.realtime.toEnforcementAndroid(owner, androidState);
        // FR-ENF-03: FCM data message ENFORCEMENT_SYNC carries only version.
        void this.pushFcmSync(owner, state.version);
        if (
          androidState.android.active &&
          androidState.focusLock.active &&
          androidState.focusLock.sessionId
        ) {
          await this.queue.scheduleAckTimeout?.(
            owner,
            androidState.focusLock.sessionId,
            state.version,
            ENFORCEMENT_ACK_TIMEOUT_SECONDS * 1000,
          );
        }
      }
      if (due) await this.queue.schedule(owner, due);
      return result;
    }
  }
  private async pushFcmSync(owner: string, version: number): Promise<void> {
    try {
      const push = this.moduleRef?.get<PushSender>(PUSH_SENDER, { strict: false });
      await push?.sendData?.(owner, {
        type: 'ENFORCEMENT_SYNC',
        version: String(version),
      });
    } catch {
      this.logger.warn('Android enforcement FCM sync push failed');
    }
  }
}
