import {
  SCREEN_DEGRADED_FAILURES,
  SCREEN_IRRELEVANT_CONSECUTIVE,
  SCREEN_IRRELEVANT_MIN_CONFIDENCE,
  SCREEN_IRRELEVANT_STRONG_CONFIDENCE,
} from '@fokuslah/shared';
import type { ScreenResult } from './types';

/** Bounded to a live focus/share generation. Never retains a domain, image, or prompt. */
export class ScreenMonitor {
  private readonly seen = new Set<string>();
  private latest = -Infinity;
  private first: number | undefined;
  private qualifying = 0;
  private failures = 0;
  /** Per-generation count changes only after validation, monotonic-time and deduplication checks. */
  get revision(): number {
    return this.seen.size;
  }
  get degraded(): boolean {
    return this.failures >= SCREEN_DEGRADED_FAILURES;
  }
  get onset(): number | undefined {
    return this.qualifying >= SCREEN_IRRELEVANT_CONSECUTIVE ? this.first : undefined;
  }
  /** Only a distinct first accepted observation can arm the host's one fresh follow-up. */
  get pendingConfirmationAt(): number | undefined {
    return this.qualifying === 1 ? this.first : undefined;
  }

  resetStreak(): void {
    this.first = undefined;
    this.qualifying = 0;
  }
  push(result: ScreenResult): boolean {
    const { t, observationId, confidence, relevance } = result;
    if (
      result.cached ||
      !observationId ||
      !Number.isFinite(t) ||
      t <= this.latest ||
      this.seen.has(observationId) ||
      !Number.isFinite(confidence) ||
      confidence < 0 ||
      confidence > 1
    )
      return false;
    this.latest = t;
    this.seen.add(observationId);
    if (relevance === 'ERROR') {
      this.failures++;
      if (this.degraded) this.resetStreak();
      return true;
    }
    this.failures = 0;
    if (confidence < SCREEN_IRRELEVANT_MIN_CONFIDENCE) return true;
    if (relevance === 'RELEVANT') this.resetStreak();
    if (relevance === 'IRRELEVANT') {
      this.first ??= t;
      this.qualifying =
        confidence >= SCREEN_IRRELEVANT_STRONG_CONFIDENCE
          ? Math.max(this.qualifying + 1, SCREEN_IRRELEVANT_CONSECUTIVE)
          : this.qualifying + 1;
    }
    return true;
  }
}
