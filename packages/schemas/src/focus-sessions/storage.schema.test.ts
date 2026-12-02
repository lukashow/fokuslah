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

  it('requires per-channel motion levels, not frames, and never a BAD calibration', () => {
    const channel = { noise: 0.02, noiseHigh: 0.05, work: 0.4 };
    const samples = { translation: channel, articulation: channel, quality: 'GOOD', fps: 17 };
    expect(CalibrationHandSamplesSchema.safeParse(samples).success).toBe(true);
    expect(CalibrationHandSamplesSchema.safeParse({ ...samples, quality: 'BAD' }).success).toBe(
      false,
    );
    expect(
      CalibrationHandSamplesSchema.safeParse({ ...samples, articulation: { ...channel, work: -1 } })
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
