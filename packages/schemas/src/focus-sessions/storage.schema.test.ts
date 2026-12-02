import { describe, expect, it } from 'vitest';
import {
  CalibrationHandSamplesSchema,
  SessionEventPayloadSchemas,
  SessionMetricsSnapshotSchema,
} from './storage.schema';

describe('database JSON snapshots', () => {
  it('rejects screen evidence hidden inside otherwise valid event payloads', () => {
    expect(
      SessionEventPayloadSchemas.RESUMED.safeParse({ tabContext: { title: 'private' } }).success,
    ).toBe(false);
    expect(SessionEventPayloadSchemas.RESUMED.safeParse({}).success).toBe(true);
  });

  it('requires numeric calibration summaries, not frames or mismatched variances', () => {
    const summary = { mean: [0.2, 0.6], variance: [0.05, 0.03] };
    const samples = { IDLE: summary, PHONE: summary, WORKING: summary };
    expect(CalibrationHandSamplesSchema.safeParse(samples).success).toBe(true);
    expect(
      CalibrationHandSamplesSchema.safeParse({ ...samples, PHONE: { ...summary, variance: [0.1] } })
        .success,
    ).toBe(false);
    expect(CalibrationHandSamplesSchema.safeParse({ ...samples, image: 'base64' }).success).toBe(
      false,
    );
  });

  it('accepts a nullable percentage for a session without focus time', () => {
    const snapshot = {
      totalSeconds: 0,
      plannedFocusSeconds: 1500,
      focusSeconds: 0,
      breakSeconds: 0,
      pausedSeconds: 0,
      violationSeconds: 0,
      productiveSeconds: 0,
      productivityPercent: null,
      violationCount: 0,
      recoveryCount: 0,
      interceptCount: 0,
      timeToFirstViolationSeconds: null,
      perTask: [],
    };
    expect(SessionMetricsSnapshotSchema.safeParse(snapshot).success).toBe(true);
    expect(
      SessionMetricsSnapshotSchema.safeParse({ ...snapshot, productiveSeconds: -1 }).success,
    ).toBe(false);
  });
});
