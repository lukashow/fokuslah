import { describe, expect, it } from 'vitest';
import { BROWSER_ONLY_CONSENT_VERSION } from '@fokuslah/shared';
import { StartFocusSessionSchema } from './start.schema';
import { AdvanceFocusSessionSchema, ExtendFocusSessionSchema } from './commands.schema';
import { UpsertDistractionEventsSchema } from './distraction.schema';

const monitoring = {
  components: [] as ('FACE' | 'SCREEN' | 'GAZE' | 'HAND' | 'MOBILE_PRESENCE')[],
  handSource: 'WEBCAM' as const,
  violationGraceSeconds: 10,
  autoPauseOnViolation: true,
  handIdleThresholdSeconds: 120,
  screenHeartbeatSeconds: 60,
  alertTypes: ['SOUND'] as const,
};

const timer = {
  preset: 'CLASSIC' as const,
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  cyclesBeforeLongBreak: 4,
  plannedCycles: 4,
  autoStartBreaks: true,
  autoStartFocus: false,
};

const start = (overrides: Record<string, unknown> = {}) => ({
  name: 'Study',
  category: 'STUDY',
  timerConfig: timer,
  monitoringConfig: monitoring,
  ...overrides,
});

describe('StartFocusSessionSchema', () => {
  it('requires intendedActivity only when SCREEN monitoring is selected', () => {
    expect(StartFocusSessionSchema.safeParse(start()).success).toBe(true);
    expect(
      StartFocusSessionSchema.safeParse(
        start({ monitoringConfig: { ...monitoring, components: [] } }),
      ).success,
    ).toBe(true);

    const screen = {
      ...monitoring,
      components: ['SCREEN'],
      browserOnlyConsentVersion: BROWSER_ONLY_CONSENT_VERSION,
    };
    expect(
      StartFocusSessionSchema.safeParse(
        start({
          monitoringConfig: { ...monitoring, components: ['SCREEN'] },
          intendedActivity: 'Read chapter 3',
        }),
      ).success,
    ).toBe(false);
    const missing = StartFocusSessionSchema.safeParse(start({ monitoringConfig: screen }));
    expect(missing.success).toBe(false);
    expect(
      StartFocusSessionSchema.safeParse(start({ monitoringConfig: screen, intendedActivity: ' ' }))
        .success,
    ).toBe(false);
    expect(
      StartFocusSessionSchema.safeParse(
        start({ monitoringConfig: screen, intendedActivity: 'Read chapter 3' }),
      ).success,
    ).toBe(true);
  });

  it('bounds the name, intended activity and accepted task selection shape', () => {
    expect(StartFocusSessionSchema.safeParse(start({ name: '' })).success).toBe(false);
    expect(StartFocusSessionSchema.safeParse(start({ name: 'x'.repeat(101) })).success).toBe(false);
    expect(
      StartFocusSessionSchema.safeParse(start({ intendedActivity: 'x'.repeat(501) })).success,
    ).toBe(false);
    const parsed = StartFocusSessionSchema.parse(
      start({ taskIds: ['00000000-0000-4000-8000-000000000001'] }),
    );
    expect(parsed.taskIds).toHaveLength(1);
  });

  it('rejects timer values outside BR-SES-17 bounds', () => {
    expect(
      StartFocusSessionSchema.safeParse(start({ timerConfig: { ...timer, focusMinutes: 1 } }))
        .success,
    ).toBe(false);
    expect(
      StartFocusSessionSchema.safeParse(start({ timerConfig: { ...timer, plannedCycles: 13 } }))
        .success,
    ).toBe(false);
  });
});

describe('command schemas', () => {
  it('accepts only the documented extension options (BR-SES-06)', () => {
    for (const minutes of [5, 10, 15]) {
      expect(ExtendFocusSessionSchema.safeParse({ minutes }).success).toBe(true);
    }
    expect(ExtendFocusSessionSchema.safeParse({ minutes: 20 }).success).toBe(false);
    expect(ExtendFocusSessionSchema.safeParse({ minutes: 5, extra: true }).success).toBe(false);
  });

  it('requires an expected phase and cycle on advance so retries can be detected', () => {
    expect(
      AdvanceFocusSessionSchema.safeParse({ expectedPhase: 'FOCUS', expectedCycle: 2 }).success,
    ).toBe(true);
    expect(AdvanceFocusSessionSchema.safeParse({ expectedPhase: 'FOCUS' }).success).toBe(false);
    expect(
      AdvanceFocusSessionSchema.safeParse({ expectedPhase: 'BREAK', expectedCycle: 1 }).success,
    ).toBe(false);
  });
});

describe('UpsertDistractionEventsSchema', () => {
  const violation = {
    id: '00000000-0000-4000-8000-000000000010',
    kind: 'VIOLATION',
    source: 'FACE_ABSENT',
    startedAt: '2026-12-01T08:10:00.000Z',
  };

  it('accepts an open violation and its later close by the same id', () => {
    expect(UpsertDistractionEventsSchema.safeParse({ events: [violation] }).success).toBe(true);
    expect(
      UpsertDistractionEventsSchema.safeParse({
        events: [
          {
            ...violation,
            endedAt: '2026-12-01T08:12:00.000Z',
            endReason: 'RECOVERED',
          },
        ],
      }).success,
    ).toBe(true);
  });

  it('caps the batch at 100 and validates timestamps', () => {
    const many = Array.from({ length: 101 }, (_unused, index) => ({
      ...violation,
      id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    }));
    expect(UpsertDistractionEventsSchema.safeParse({ events: many }).success).toBe(false);
    expect(
      UpsertDistractionEventsSchema.safeParse({
        events: [{ ...violation, endedAt: '2026-12-01T08:09:00.000Z' }],
      }).success,
    ).toBe(false);
  });

  it('keeps intercepts instantaneous', () => {
    const intercept = { ...violation, kind: 'INTERCEPT', source: 'BLOCKED_SITE' };
    expect(UpsertDistractionEventsSchema.safeParse({ events: [intercept] }).success).toBe(false);
    expect(
      UpsertDistractionEventsSchema.safeParse({
        events: [{ ...intercept, endedAt: violation.startedAt }],
      }).success,
    ).toBe(true);
  });
});
