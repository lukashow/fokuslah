import {
  ALERT_MAX_REPEATS,
  ALERT_REPEAT_SECONDS,
  RECOVERY_STABLE_SECONDS,
  type DistractionSource,
  type ViolationEndReason,
} from '@fokuslah/shared';

import type { EngineOutput } from './types';

export type EpisodeCondition = {
  source: DistractionSource;
  state: 'active' | 'clear' | 'suspended';
  graceMs: number;
  /** Time of observed onset, clearance or signal loss, not message delivery time. */
  since?: number;
  /** SCREEN recovers on a fresh RELEVANT observation without the physical recovery delay. */
  recoveryMs?: number;
  /** An asynchronous host witness can defer a decision without promoting a stale onset. */
  mayDecide?: boolean;
};
export type EpisodePolicy = { autoPause: boolean; sound: boolean; overlay: boolean };

type Episode = {
  onset: number;
  clearAt?: number;
  open?: { id: string; repeats: number; lastAlertAt: number };
};

/** BR-MON-02…06. Callers provide ordered observations and one batch per instant. */
export class EpisodeTracker {
  private readonly episodes = new Map<DistractionSource, Episode>();
  private requestedPause = false;

  constructor(private readonly nextId: () => string) {}

  decisionAt(source: DistractionSource, graceMs: number) {
    const e = this.episodes.get(source);
    if (!e) return;
    if (!e.open && e.clearAt === undefined) return e.onset + graceMs;
    if (e.open && e.clearAt !== undefined) return e.clearAt + RECOVERY_STABLE_SECONDS * 1000;
  }

  update(
    now: number,
    conditions: readonly EpisodeCondition[],
    policy: EpisodePolicy,
  ): EngineOutput[] {
    const out: EngineOutput[] = [];
    for (const condition of conditions) this.observe(now, condition, policy, out);

    // Evaluate the group only after all sources: never resume in between two simultaneous causes.
    const first = [...this.episodes.values()].find((episode) => episode.open)?.open;
    if (first && policy.autoPause && !this.requestedPause) {
      this.requestedPause = true;
      out.push({ type: 'REQUEST_AUTO_PAUSE', distractionEventId: first.id });
    } else if (!first && this.requestedPause) {
      this.requestedPause = false;
      out.push({ type: 'REQUEST_AUTO_RESUME' });
    }
    return out;
  }

  private observe(
    now: number,
    input: EpisodeCondition,
    policy: EpisodePolicy,
    out: EngineOutput[],
  ) {
    const { source, state } = input;
    const at = Math.min(input.since ?? now, now);
    let episode = this.episodes.get(source);
    if (state === 'suspended') {
      // Loss of evidence is not evidence of recovery. Never promote a pending onset on loss.
      if (episode) this.close(source, episode, at, 'SESSION_PAUSED', out);
      return;
    }
    const recoveryMs = input.recoveryMs ?? RECOVERY_STABLE_SECONDS * 1000;
    if (
      input.mayDecide !== false &&
      episode?.clearAt !== undefined &&
      at - episode.clearAt >= recoveryMs
    ) {
      this.close(source, episode, episode.clearAt, 'RECOVERED', out);
      episode = undefined;
    }
    if (!episode) {
      if (state === 'clear') return;
      episode = { onset: at };
      this.episodes.set(source, episode);
    }
    if (state === 'active') {
      delete episode.clearAt;
    } else {
      episode.clearAt ??= at;
    }
    if (!episode.open) {
      if (input.mayDecide === false) {
        if (state === 'clear') this.episodes.delete(source);
        return;
      }
      if ((episode.clearAt ?? now) - episode.onset < input.graceMs) {
        if (state === 'clear') this.episodes.delete(source);
        return;
      }
      const id = this.nextId();
      episode.open = { id, repeats: 0, lastAlertAt: now };
      out.push({
        type: 'VIOLATION_STARTED',
        event: { id, source, kind: 'VIOLATION', startedAt: episode.onset },
      });
      if (policy.sound || policy.overlay) out.push({ type: 'ALERT', source, repeat: 0 });
    }
    if (
      input.mayDecide !== false &&
      episode.clearAt !== undefined &&
      now - episode.clearAt >= recoveryMs
    ) {
      this.close(source, episode, episode.clearAt, 'RECOVERED', out);
      return;
    }
    const open = episode.open;
    if (
      policy.sound &&
      open.repeats < ALERT_MAX_REPEATS &&
      now - open.lastAlertAt >= ALERT_REPEAT_SECONDS * 1000
    ) {
      // Sparse timer ticks must not burst several missed sounds into the same instant.
      open.lastAlertAt = now;
      out.push({ type: 'ALERT', source, repeat: ++open.repeats });
    }
  }

  acknowledge(now: number): EngineOutput[] {
    const out: EngineOutput[] = [];
    for (const [source, episode] of this.episodes) {
      if (!episode.open) continue;
      const stillActive = episode.clearAt === undefined;
      this.close(source, episode, now, 'ACKNOWLEDGED', out);
      // A screen episode is evidence-counted, not duration-counted: await two new checks.
      if (stillActive && source !== 'SCREEN_IRRELEVANT') this.episodes.set(source, { onset: now });
    }
    if (this.requestedPause) out.push({ type: 'REQUEST_AUTO_RESUME' });
    this.requestedPause = false;
    return out;
  }

  /** A manual/technical pause, break, or session end must never auto-resume the host. */
  stop(now: number, reason: ViolationEndReason): EngineOutput[] {
    const out: EngineOutput[] = [];
    for (const [source, episode] of this.episodes) this.close(source, episode, now, reason, out);
    this.requestedPause = false;
    return out;
  }

  private close(
    source: DistractionSource,
    episode: Episode,
    at: number,
    endReason: ViolationEndReason,
    out: EngineOutput[],
  ) {
    if (episode.open) {
      out.push({
        type: 'VIOLATION_ENDED',
        id: episode.open.id,
        endedAt: Math.max(episode.onset, at),
        endReason,
      });
    }
    this.episodes.delete(source);
  }
}
