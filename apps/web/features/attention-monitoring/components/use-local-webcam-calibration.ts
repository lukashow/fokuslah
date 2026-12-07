'use client';

import { useEffect, useState } from 'react';
import {
  loadLocalCalibration,
  clearLocalCalibration,
  type LocalCalibration,
} from '@/features/attention-monitoring/components/local-calibration';

/**
 * The pre-focus checklist needs to know whether a webcam calibration exists
 * (web-only M3-03 slice: localStorage until the profile API lands) and when it
 * was saved. The value is read once on mount so the Focus Proctoring panel can
 * show "Last calibrated: <date>" instead of "Not calibrated yet".
 */
export function useLocalWebcamCalibration(): {
  calibrated: boolean;
  calibratedAt: number | null;
  clear: () => void;
} {
  const [calibration, setCalibration] = useState<LocalCalibration | null>(null);
  useEffect(() => {
    const saved = loadLocalCalibration();
    const bounds = saved?.headBounds;
    if (
      bounds &&
      [
        bounds.yawMin,
        bounds.yawMax,
        bounds.pitchMin,
        bounds.pitchMax,
        bounds.baseline?.yaw,
        bounds.baseline?.pitch,
      ].every((value) => Number.isFinite(value)) &&
      bounds.yawMin <= bounds.yawMax &&
      bounds.pitchMin <= bounds.pitchMax
    ) {
      setCalibration(saved);
    }
  }, []);
  const clear = () => {
    clearLocalCalibration();
    setCalibration(null);
  };
  return {
    calibrated: calibration !== null,
    calibratedAt: Number.isFinite(calibration?.savedAt) ? (calibration?.savedAt ?? null) : null,
    clear,
  };
}
