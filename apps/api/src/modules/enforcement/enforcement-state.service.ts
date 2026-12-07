import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import {
  computeEnforcementState,
  ENFORCEMENT_ACK_TIMEOUT_SECONDS,
  ENFORCEMENT_FOCUS_VALIDITY_MINUTES,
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
      // Legacy browser preferences are retained in storage and in Android's
      // existing projection, but do not control browser enforcement any more.
      // Browser permissions, signed-in registration and lease expiry are still
      // enforced by the extension before it installs any rules.
      const androidState = this.env.FEATURE_ENFORCEMENT
        ? computeEnforcementState(
            { ...input, settings: { ...input.settings, focusModeEnabled: false }, version },
            now,
          )
        : undefined;
      const state =
        this.env.FEATURE_BROWSER_ENFORCEMENT || !androidState
          ? computeEnforcementState(
              {
                ...input,
                settings: {
                  ...input.settings,
                  focusModeEnabled: true,
                  dailyAccountabilityEnabled: true,
                },
                version,
              },
              now,
            )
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
            androidState?.dailyLock,
            androidState?.web,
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
          // Keep Android's own boundaries; a browser-only midnight or focus
          // lease must not shorten or extend the phone's cached lease.
          validUntil:
            result === androidState && result !== state
              ? result.focusLock.active
                ? new Date(
                    Math.min(
                      Date.parse(result.validUntil),
                      Date.parse(prior.computedAt) + ENFORCEMENT_FOCUS_VALIDITY_MINUTES * 60_000,
                    ),
                  ).toISOString()
                : result.validUntil
              : prior.validUntil,
        };
      const boundaries: number[] = [];
      if (state.focusLock.active) boundaries.push(+now + ENFORCEMENT_REFRESH_MINUTES * 60_000);
      if (
        (this.env.FEATURE_BROWSER_ENFORCEMENT && input.daily.targetMinutes !== null) ||
        input.settings.dailyAccountabilityEnabled ||
        input.android?.dailyEnabled
      )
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
