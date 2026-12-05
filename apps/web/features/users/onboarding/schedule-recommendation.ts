import type { Weekday } from '@fokuslah/shared';

/**
 * Deterministic local "AI" for the schedule Q&A fallback. No request leaves the
 * browser (PRV-08): the chip answers and the optional note map to a single
 * recommended focus window plus a rationale key the UI translates.
 */
export type Alertness = 'EARLY' | 'MIDDAY' | 'AFTERNOON' | 'NIGHT';
export type Commitment = 'NONE' | 'MORNING' | 'AFTERNOON' | 'EVENING';
export type FocusSpan = 'SHORT' | 'MEDIUM' | 'LONG';

export interface ScheduleAnswers {
  alertness: Alertness;
  commitment: Commitment;
  span: FocusSpan;
  /** Optional free text; only simple keywords are used, never stored. */
  note?: string;
}

export interface ScheduleRecommendation {
  startTime: string;
  endTime: string;
  days: Weekday[];
  rationale: 'ALERT' | 'CLEAR_OF_COMMITMENTS' | 'SHORT_BURST' | 'DEEP_BLOCK';
  rationaleParams: { start: string; end: string };
}

const BASE_WINDOW: Record<Alertness, { start: number; end: number }> = {
  EARLY: { start: 6 * 60, end: 9 * 60 },
  MIDDAY: { start: 9 * 60, end: 12 * 60 },
  AFTERNOON: { start: 13 * 60, end: 17 * 60 },
  NIGHT: { start: 20 * 60, end: 23 * 60 },
};

const SPAN_MINUTES: Record<FocusSpan, number> = {
  SHORT: 25,
  MEDIUM: 45,
  LONG: 90,
};

const COMMITMENT_BLOCK: Record<Commitment, { start: number; end: number } | null> = {
  NONE: null,
  MORNING: { start: 9 * 60, end: 12 * 60 },
  AFTERNOON: { start: 12 * 60, end: 17 * 60 },
  EVENING: { start: 17 * 60, end: 21 * 60 },
};

function hm(minutes: number): string {
  const value = ((minutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const hours = String(Math.floor(value / 60)).padStart(2, '0');
  const mins = String(value % 60).padStart(2, '0');
  return `${hours}:${mins}`;
}

function overlaps(a: { start: number; end: number }, b: { start: number; end: number }): boolean {
  return a.start < b.end && b.start < a.end;
}

/**
 * Picks a start inside the alertness window that does not collide with the
 * user's fixed commitment; if the whole window is blocked, it moves one hour
 * later. The block length follows the reported focus span.
 */
export function recommendSchedule(answers: ScheduleAnswers): ScheduleRecommendation {
  const base = BASE_WINDOW[answers.alertness];
  const blocked = COMMITMENT_BLOCK[answers.commitment];
  const span = SPAN_MINUTES[answers.span];
  let start = base.start;

  if (blocked) {
    const candidate = { start, end: start + span };
    // A commitment inside the alert window pushes the block to its end; the
    // result may sit just outside the window rather than overlap the commitment.
    if (overlaps(candidate, blocked)) start = blocked.end;
  } else if (start + span > base.end) {
    // Keep the recommendation inside the chosen window when it fits.
    start = Math.max(base.start, base.end - span);
  }

  const note = answers.note?.toLowerCase() ?? '';
  const days: Weekday[] = /weekend|saturday|sunday/.test(note)
    ? ['SATURDAY', 'SUNDAY']
    : /every day|daily|all week/.test(note)
      ? ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']
      : ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'];

  const rationale: ScheduleRecommendation['rationale'] = blocked
    ? 'CLEAR_OF_COMMITMENTS'
    : answers.span === 'SHORT'
      ? 'SHORT_BURST'
      : answers.span === 'LONG'
        ? 'DEEP_BLOCK'
        : 'ALERT';

  return {
    startTime: hm(start),
    endTime: hm(start + span),
    days,
    rationale,
    rationaleParams: { start: hm(start), end: hm(start + span) },
  };
}
