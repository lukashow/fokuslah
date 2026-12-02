import { describe, expect, it } from 'vitest';
import {
  CompanionCalibrationSchema,
  CompanionCheckResetSchema,
  CompanionSignalSchema,
} from './companion.schema';

const id = '0b6f2b52-3c2a-4b8e-9f6a-0f1c2d3e4f50';
const channel = { noise: 0.02, noiseHigh: 0.05, work: 0.4 };
const handSamples = { translation: channel, articulation: channel, quality: 'WEAK', fps: 15 };

describe('companion realtime schemas', () => {
  it('accepts a state-change signal and rejects image data or unknown states', () => {
    const signal = {
      sessionId: id,
      at: 1_764_669_600_000,
      handState: 'NO_HANDS',
      phoneDetected: null,
      handCheck: 'PENDING',
      fps: 12.5,
    };
    expect(CompanionSignalSchema.safeParse(signal).success).toBe(true);
    expect(CompanionSignalSchema.safeParse({ ...signal, handState: 'AWAY' }).success).toBe(false);
    expect(CompanionSignalSchema.safeParse({ ...signal, frame: 'base64' }).success).toBe(false);
  });

  it('carries calibration numbers and a device label only', () => {
    const calibration = { handSamples, deviceLabel: 'android:Pixel 8', algorithmVersion: 1 };
    expect(CompanionCalibrationSchema.safeParse(calibration).success).toBe(true);
    expect(
      CompanionCalibrationSchema.safeParse({ ...calibration, landmarks: [[0.1, 0.2]] }).success,
    ).toBe(false);
  });

  it('addresses a check reset to one companion', () => {
    expect(CompanionCheckResetSchema.safeParse({ companionId: id, sessionId: id }).success).toBe(
      true,
    );
    expect(CompanionCheckResetSchema.safeParse({ sessionId: id }).success).toBe(false);
  });
});
