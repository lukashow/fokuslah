'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CALIBRATION_GAZE_HOLD_MS,
  CALIBRATION_HEAD_HOLD_MS,
  CALIBRATION_MIN_SAMPLES,
  MONITORING_ENGINE_VERSION,
} from '@fokuslah/shared';
import type { CreateCalibrationProfile } from '@fokuslah/schemas';
import type { SignalFrame } from '../engine/types';
import { MonitoringController } from '../worker/monitoring-controller';
import { computeGazeBounds, computeHeadBounds } from './calibration-math';
import { useCreateCalibrationProfile } from '../api/calibration-profiles';

type HeadDirection = 'left' | 'right' | 'up' | 'down';
type GazeCorner = 'TL' | 'TR' | 'BL' | 'BR';

export type WizardStep =
  | 'setup'
  | 'face-check'
  | 'head-center'
  | 'head-left'
  | 'head-right'
  | 'head-up'
  | 'head-down'
  | 'gaze-intro'
  | 'gaze-TL'
  | 'gaze-TR'
  | 'gaze-BL'
  | 'gaze-BR'
  | 'saving'
  | 'done'
  | 'error';

type HeadSample = { yaw: number; pitch: number };
type GazeSample = { x: number; y: number };

export type WizardState = {
  step: WizardStep;
  progress: number;
  faceDetected: boolean;
  error: string | null;
  profileId: string | null;
  videoElement: HTMLVideoElement | null;
};

const HEAD_DIRECTIONS: HeadDirection[] = ['left', 'right', 'up', 'down'];
const GAZE_CORNERS: GazeCorner[] = ['TL', 'TR', 'BL', 'BR'];

export function useCalibrationWizard(options: {
  components: ('FACE' | 'GAZE')[];
  profileName: string;
  isDefault?: boolean;
  onDone?: (profileId: string) => void;
}) {
  const { components, profileName, isDefault, onDone } = options;
  const includeHead = components.includes('FACE');
  const includeGaze = components.includes('GAZE');

  const [state, setState] = useState<WizardState>({
    step: 'setup',
    progress: 0,
    faceDetected: false,
    error: null,
    profileId: null,
    videoElement: null,
  });

  const controllerRef = useRef<MonitoringController | null>(null);
  const samplesRef = useRef({
    baseline: null as HeadSample | null,
    head: {
      left: [] as HeadSample[],
      right: [] as HeadSample[],
      up: [] as HeadSample[],
      down: [] as HeadSample[],
    },
    gaze: {
      TL: [] as GazeSample[],
      TR: [] as GazeSample[],
      BL: [] as GazeSample[],
      BR: [] as GazeSample[],
    },
  });
  const collectingRef = useRef(false);
  const holdStartRef = useRef(0);
  const stepRef = useRef<WizardStep>('setup');
  const createProfile = useCreateCalibrationProfile();

  // Keep stepRef in sync
  useEffect(() => {
    stepRef.current = state.step;
  }, [state.step]);

  const handleSignal = useCallback((frame: SignalFrame) => {
    const face = frame.face;
    const hasFace = face?.present ?? false;
    setState((s) => (s.faceDetected !== hasFace ? { ...s, faceDetected: hasFace } : s));

    if (!collectingRef.current || !face?.present) return;

    const current = stepRef.current;
    if (current === 'head-center' && face.yawDeg != null && face.pitchDeg != null) {
      samplesRef.current.baseline = { yaw: face.yawDeg, pitch: face.pitchDeg };
    } else if (current.startsWith('head-') && face.yawDeg != null && face.pitchDeg != null) {
      const dir = current.replace('head-', '') as HeadDirection;
      if (dir in samplesRef.current.head) {
        samplesRef.current.head[dir as keyof typeof samplesRef.current.head].push({
          yaw: face.yawDeg,
          pitch: face.pitchDeg,
        });
      }
    } else if (current.startsWith('gaze-') && face.gaze) {
      const corner = current.replace('gaze-', '') as GazeCorner;
      if (corner in samplesRef.current.gaze) {
        samplesRef.current.gaze[corner].push({ x: face.gaze.x, y: face.gaze.y });
      }
    }
  }, []);

  // Stable refs for options that change between renders
  const optionsRef = useRef({ includeHead, includeGaze, profileName, components, isDefault, onDone });
  useEffect(() => {
    optionsRef.current = { includeHead, includeGaze, profileName, components, isDefault, onDone };
  });

  const beginStep = useCallback((step: WizardStep, collecting: boolean) => {
    collectingRef.current = collecting;
    if (collecting) holdStartRef.current = Date.now();
    setState((s) => ({ ...s, step, progress: 0 }));
  }, []);

  const doSaveProfile = useCallback(async () => {
    beginStep('saving', false);
    try {
      const { includeHead: head, includeGaze: gaze, profileName: name, components: comps, isDefault: def, onDone: done } = optionsRef.current;
      const samples = samplesRef.current;
      const headBounds =
        head && samples.baseline
          ? computeHeadBounds(samples.head, samples.baseline)
          : null;
      const gazeBounds =
        gaze && samples.gaze.TL.length >= CALIBRATION_MIN_SAMPLES
          ? computeGazeBounds(samples.gaze)
          : null;

      const input: CreateCalibrationProfile = {
        name,
        cameraSource: 'WEBCAM',
        components: comps,
        algorithmVersion: MONITORING_ENGINE_VERSION,
        headBounds: headBounds ?? undefined,
        gazeBounds: gazeBounds ?? undefined,
        isDefault: def ?? true,
      };

      const result = await createProfile.mutateAsync(input);
      setState((s) => ({ ...s, step: 'done', profileId: result.id }));
      done?.(result.id);
    } catch (e) {
      setState((s) => ({
        ...s,
        step: 'error',
        error: e instanceof Error ? e.message : 'Failed to save profile',
      }));
    }
  }, [beginStep, createProfile]);

  // Ref-based advance so the timer effect never has stale closures
  const advanceRef = useRef<(step: WizardStep) => void>(() => {});
  advanceRef.current = (currentStep: WizardStep) => {
    const { includeHead: head, includeGaze: gaze } = optionsRef.current;
    if (currentStep === 'head-center') {
      if (head) {
        beginStep('head-left', true);
      } else if (gaze) {
        beginStep('gaze-intro', false);
      } else {
        void doSaveProfile();
      }
    } else if (currentStep.startsWith('head-')) {
      const dir = currentStep.replace('head-', '') as HeadDirection;
      const idx = HEAD_DIRECTIONS.indexOf(dir);
      if (idx < HEAD_DIRECTIONS.length - 1) {
        const next = HEAD_DIRECTIONS[idx + 1];
        if (next) beginStep(`head-${next}` as WizardStep, true);
      } else if (gaze) {
        beginStep('gaze-intro', false);
      } else {
        void doSaveProfile();
      }
    } else if (currentStep.startsWith('gaze-')) {
      const corner = currentStep.replace('gaze-', '') as GazeCorner;
      const idx = GAZE_CORNERS.indexOf(corner);
      if (idx < GAZE_CORNERS.length - 1) {
        const next = GAZE_CORNERS[idx + 1];
        if (next) beginStep(`gaze-${next}` as WizardStep, true);
      } else {
        void doSaveProfile();
      }
    }
  };

  // Hold timer: runs progress bar and auto-advances when the hold is complete
  useEffect(() => {
    if (!collectingRef.current) return;
    const step = state.step;
    const isHead = step.startsWith('head-');
    const isGaze = step.startsWith('gaze-');
    if (!isHead && !isGaze) return;

    const holdMs = isGaze ? CALIBRATION_GAZE_HOLD_MS : CALIBRATION_HEAD_HOLD_MS;
    const id = setInterval(() => {
      const elapsed = Date.now() - holdStartRef.current;
      const pct = Math.min(1, elapsed / holdMs);
      setState((s) => ({ ...s, progress: pct }));

      if (elapsed >= holdMs) {
        collectingRef.current = false;
        clearInterval(id);
        advanceRef.current(step);
      }
    }, 100);
    return () => clearInterval(id);
  }, [state.step]);

  const start = useCallback(async () => {
    try {
      const controller = new MonitoringController({
        wasmPath: '/models/wasm/',
        modelPath: '/models/face_landmarker.task',
        delegate: 'GPU',
        onSignal: handleSignal,
        onStatus: (status, detail) => {
          if (status === 'error') {
            setState((s) => ({ ...s, step: 'error', error: detail ?? 'Worker error' }));
          }
        },
      });

      controllerRef.current = controller;
      await controller.acquireCamera();
      setState((s) => ({ ...s, videoElement: controller.videoElement }));
      await controller.start();
      beginStep('face-check', false);
    } catch (e) {
      setState((s) => ({
        ...s,
        step: 'error',
        error: e instanceof Error ? e.message : 'Camera error',
      }));
    }
  }, [handleSignal, beginStep]);

  const confirmFace = useCallback(() => {
    beginStep('head-center', true);
  }, [beginStep]);

  const startGaze = useCallback(() => {
    beginStep('gaze-TL', true);
  }, [beginStep]);

  const retry = useCallback(() => {
    samplesRef.current = {
      baseline: null,
      head: { left: [], right: [], up: [], down: [] },
      gaze: { TL: [], TR: [], BL: [], BR: [] },
    };
    beginStep('setup', false);
  }, [beginStep]);

  const cleanup = useCallback(() => {
    controllerRef.current?.stop();
    controllerRef.current = null;
  }, []);

  useEffect(() => cleanup, [cleanup]);

  return { state, start, confirmFace, startGaze, retry, cleanup };
}
