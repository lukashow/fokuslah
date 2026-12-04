'use client';

import { useEffect, useState } from 'react';
import {
  loadLocalCalibration,
  clearLocalCalibration,
} from '@/features/attention-monitoring/components/local-calibration';

/**
 * The pre-focus checklist needs to know whether a webcam calibration exists
 * (web-only M3-03 slice: localStorage until the profile API lands). The
 * value is read once on mount so the Focus Proctoring panel can show
 * "Calibrated" instead of "Calibration needed".
 */
export function useLocalWebcamCalibration(): { calibrated: boolean; clear: () => void } {
  const [calibrated, setCalibrated] = useState(false);
  useEffect(() => {
    setCalibrated(loadLocalCalibration() !== null);
  }, []);
  const clear = () => {
    clearLocalCalibration();
    setCalibrated(false);
  };
  return { calibrated, clear };
}
