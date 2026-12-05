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
    setCalibration(loadLocalCalibration());
  }, []);
  const clear = () => {
    clearLocalCalibration();
    setCalibration(null);
  };
  return {
    calibrated: calibration !== null,
    calibratedAt: calibration?.savedAt ?? null,
    clear,
  };
}
