'use client';

/**
 * In-session webcam monitoring. The camera runtime turns FaceLandmarker
 * observations into numeric `SignalFrame`s, the shared ViolationEngine decides
 * conditions, and only distraction metadata is persisted (PRV-01/02). The
 * frames themselves never leave this component.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { FocusSessionState } from '@fokuslah/schemas';
import type { DistractionSource, ViolationEndReason } from '@fokuslah/shared';
import { ScreenEvents } from '@/features/screen-monitoring/api/screen-events';
import { focusSessionKeys } from '@/features/focus-sessions/keys';
import { ViolationEngine } from './engine/violation-engine';
import type { CameraCalibration, EngineOutput } from './engine/types';
import { useCalibrationCamera, type CameraFrame } from './components/use-calibration-camera';
import { loadLocalCalibration } from './components/local-calibration';

const CAMERA_SOURCES: ReadonlySet<DistractionSource> = new Set([
  'FACE_ABSENT',
  'HEAD_OUT_OF_RANGE',
  'GAZE_OUT_OF_RANGE',
]);

type Violation = {
  id: string;
  source: Extract<DistractionSource, 'FACE_ABSENT' | 'HEAD_OUT_OF_RANGE' | 'GAZE_OUT_OF_RANGE'>;
  since: number;
};

export type WebcamRuntime = {
  camera: ReturnType<typeof useCalibrationCamera>;
  /** The locally saved webcam bounds used for the live in-range indicators. */
  calibration: CameraCalibration | null;
  faceEnabled: boolean;
  gazeEnabled: boolean;
  /** Camera-based conditions are only evaluated during an eligible focus interval. */
  monitoring: boolean;
  violation: Violation | null;
  acknowledge: () => void;
  snooze: (minutes?: number) => void;
  snoozed: boolean;
  error: boolean;
  retry: () => void;
};

/** Convert the locally saved calibration to the engine's lower-case shape. */
export function toCameraCalibration(
  local: ReturnType<typeof loadLocalCalibration>,
): CameraCalibration | null {
  if (!local) return null;
  return {
    headBounds: local.headBounds,
    gazeBounds: {
      tl: local.gazeBounds.TL,
      tr: local.gazeBounds.TR,
      bl: local.gazeBounds.BL,
      br: local.gazeBounds.BR,
    },
  };
}

export function useWebcamRuntime({
  session,
  connectionId,
  offset,
  preparationPaused,
  onAlert,
}: {
  session: FocusSessionState;
  connectionId: string | undefined;
  offset: number;
  preparationPaused: boolean;
  onAlert?: () => void;
}): WebcamRuntime {
  const queries = useQueryClient();
  const [violation, setViolation] = useState<Violation | null>(null);
  const [error, setError] = useState(false);
  const [snoozedUntil, setSnoozedUntil] = useState(0);
  const episodes = useRef(new Map<string, Violation>());
  const active = useRef(false);
  const offsetRef = useRef(offset);
  offsetRef.current = offset;
  const stateRef = useRef({ session, preparationPaused, onAlert, snoozedUntil });
  stateRef.current = { session, preparationPaused, onAlert, snoozedUntil };

  const enabled =
    session.isHost &&
    (session.monitoringConfig.components.includes('FACE') ||
      session.monitoringConfig.components.includes('GAZE'));

  const now = useCallback(() => Date.now() + offsetRef.current, []);
  const live = useCallback(() => {
    const { session: s, preparationPaused: paused } = stateRef.current;
    return (
      s.isHost &&
      s.hostConnected &&
      s.status === 'ACTIVE' &&
      s.currentPhase === 'FOCUS' &&
      s.runState !== 'PAUSED' &&
      !paused
    );
  }, []);

  const engine = useMemo(
    () =>
      new ViolationEngine({
        now,
        nextId: () => crypto.randomUUID(),
      }),
    [now],
  );

  const sink = useMemo(
    () =>
      new ScreenEvents(
        session.id,
        connectionId,
        () => setError(true),
        () => {
          void queries.invalidateQueries({
            queryKey: focusSessionKeys.detail(session.id, connectionId),
          });
        },
        live,
        () => true,
        CAMERA_SOURCES,
      ),
    [session.id, connectionId, queries, live],
  );

  const output = useCallback(
    (outputs: EngineOutput[]) => {
      if (!outputs.length) return;
      let dirty = false;
      for (const event of outputs) {
        if (event.type === 'VIOLATION_STARTED' && CAMERA_SOURCES.has(event.event.source)) {
          episodes.current.set(event.event.id, {
            id: event.event.id,
            source: event.event.source as Violation['source'],
            since: event.event.startedAt,
          });
          dirty = true;
        } else if (event.type === 'VIOLATION_ENDED') {
          if (episodes.current.delete(event.id)) dirty = true;
        } else if (event.type === 'ALERT') {
          const { session: s, onAlert: alert, snoozedUntil: snoozeUntil } = stateRef.current;
          if (s.monitoringConfig.alertTypes.includes('SOUND') && Date.now() >= snoozeUntil && alert)
            alert();
        }
      }
      if (dirty) setViolation(episodes.current.values().next().value ?? null);
      void sink.deliver(outputs);
    },
    [sink],
  );

  const camera = useCalibrationCamera({
    onFrame: useCallback(
      (frame: CameraFrame) => {
        if (!live()) return;
        const face = frame.reading
          ? {
              present: true,
              yawDeg: frame.reading.yawDeg,
              pitchDeg: frame.reading.pitchDeg,
              gaze: frame.reading.gaze,
            }
          : { present: false };
        output(
          engine.pushSignal({
            t: frame.at + offsetRef.current,
            source: 'WEBCAM',
            face,
            hands: null,
            phoneDetected: null,
            fps: frame.fps,
          }),
        );
      },
      [engine, live, output],
    ),
  });

  const calibrationKey = useMemo(() => JSON.stringify(loadLocalCalibration()), [session.id]);
  const calibration = useMemo(() => toCameraCalibration(loadLocalCalibration()), [calibrationKey]);
  const configSignature = [
    session.monitoringConfig.violationGraceSeconds,
    session.monitoringConfig.autoPauseOnViolation,
    session.monitoringConfig.components.join(','),
    session.monitoringConfig.alertTypes.join(','),
  ].join('|');

  // Reconfigure only while the interval is closed; an active engine rejects it.
  useEffect(() => {
    if (active.current) {
      active.current = false;
      output(engine.setFocusActive(false, now(), 'SESSION_PAUSED'));
    }
    const config = stateRef.current.session.monitoringConfig;
    engine.configure(
      {
        ...config,
        components: config.components.filter(
          (component) => component === 'FACE' || component === 'GAZE',
        ),
      },
      calibration,
    );
  }, [engine, calibrationKey, configSignature]);

  const shouldMonitor =
    enabled &&
    session.status === 'ACTIVE' &&
    session.hostConnected &&
    session.currentPhase === 'FOCUS' &&
    session.runState !== 'PAUSED' &&
    !preparationPaused;

  // Open/close the focus interval, mirroring the screen runtime. AUTO_PAUSED is
  // still monitored so the app can confirm recovery and auto-resume.
  useEffect(() => {
    if (shouldMonitor === active.current) return;
    active.current = shouldMonitor;
    const reason: ViolationEndReason =
      session.status !== 'ACTIVE'
        ? 'SESSION_ENDED'
        : session.currentPhase !== 'FOCUS'
          ? 'PHASE_ENDED'
          : 'SESSION_PAUSED';
    output(engine.setFocusActive(shouldMonitor, now(), reason));
  }, [shouldMonitor, engine, now, output, session.status, session.currentPhase]);

  // Start the camera only for an eligible focus interval; stop on pause/break.
  useEffect(() => {
    if (!shouldMonitor) {
      camera.stop();
      return;
    }
    if (camera.landmarker === 'ready' && camera.state.kind === 'idle') void camera.start();
  }, [shouldMonitor, camera.landmarker, camera.state.kind, camera.start, camera.stop]);

  // Timer ticks keep repeats/durations moving even when the frame loop stalls.
  useEffect(() => {
    if (!active.current) return;
    const timer = window.setInterval(() => output(engine.tick(now())), 1000);
    return () => window.clearInterval(timer);
  }, [shouldMonitor, engine, now, output]);

  const acknowledge = useCallback(() => {
    output(engine.acknowledge(now()));
  }, [engine, now, output]);

  const snooze = useCallback((minutes = 1) => {
    setSnoozedUntil(Date.now() + minutes * 60_000);
  }, []);

  // Let the popup re-appear when the snooze expires.
  useEffect(() => {
    if (!snoozedUntil) return;
    const remaining = snoozedUntil - Date.now();
    if (remaining <= 0) return;
    const timer = window.setTimeout(() => setSnoozedUntil(0), remaining);
    return () => window.clearTimeout(timer);
  }, [snoozedUntil]);

  return {
    camera,
    calibration,
    faceEnabled: session.monitoringConfig.components.includes('FACE'),
    gazeEnabled: session.monitoringConfig.components.includes('GAZE'),
    monitoring: shouldMonitor,
    violation,
    acknowledge,
    snooze,
    snoozed: Date.now() < snoozedUntil,
    error,
    retry: () => void camera.start(),
  };
}

/** Kept for tests: exposes the rounded live duration. */
export function violationSeconds(since: number, offset: number, now = Date.now()) {
  return Math.max(0, Math.floor((now + offset - since) / 1000));
}
