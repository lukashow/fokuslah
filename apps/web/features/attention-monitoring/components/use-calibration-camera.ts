'use client';

/**
 * The calibration camera runtime: loads the self-hosted FaceLandmarker
 * (public/models/face-v1), opens the webcam, and runs inference in a
 * requestAnimationFrame loop feeding the pure feature extraction. Only
 * derived numbers cross component boundaries (PRV-01/02, FR-ATT-02).
 *
 * The same runtime powers the in-session live monitoring widget. Consumers
 * that need every sample (not just the latest render value) pass `onFrame`;
 * samples are throttled to the monitoring target rate and never contain an
 * image or landmark.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { readFace, type FaceReading } from '../vision/feature-extraction';

const MODEL_DIR = '/models/face-v1';
const MIRRORED = true;
const SAMPLE_INTERVAL_MS = 100;

export type CameraState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'running' }
  | { kind: 'error'; reason: 'model' | 'camera' | 'in-use' | 'denied' };

export type LandmarkerStatus = 'idle' | 'loading' | 'ready' | 'error';

/** One derived observation; `reading` is null when no face is in frame. */
export type CameraFrame = { reading: FaceReading | null; fps: number; at: number };

export type UseCalibrationCamera = {
  state: CameraState;
  landmarker: LandmarkerStatus;
  reading: FaceReading | null;
  deviceLabel: string | null;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  /** Attach the running stream to a newly mounted preview element. */
  attach: (video: HTMLVideoElement | null) => void;
  start: () => Promise<void>;
  stop: () => void;
};

export function useCalibrationCamera(options?: {
  onFrame?: (frame: CameraFrame) => void;
}): UseCalibrationCamera {
  const [landmarkerStatus, setLandmarkerStatus] = useState<LandmarkerStatus>('idle');
  const [cameraState, setCameraState] = useState<CameraState>({ kind: 'idle' });
  const [reading, setReading] = useState<FaceReading | null>(null);
  const [deviceLabel, setDeviceLabel] = useState<string | null>(null);
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fallbackVideoRef = useRef<HTMLVideoElement | null>(null);
  const onFrame = useRef(options?.onFrame);
  useEffect(() => {
    onFrame.current = options?.onFrame;
  }, [options?.onFrame]);

  // Load the model once on mount; camera permission is a separate gesture.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLandmarkerStatus('loading');
      try {
        const vision = await FilesetResolver.forVisionTasks(`${MODEL_DIR}/wasm`);
        if (cancelled) return;
        let instance: FaceLandmarker;
        try {
          instance = await FaceLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: `${MODEL_DIR}/face_landmarker.task`, delegate: 'GPU' },
            outputFaceBlendshapes: true,
            outputFacialTransformationMatrixes: true,
            runningMode: 'VIDEO',
            numFaces: 1,
          });
        } catch {
          instance = await FaceLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: `${MODEL_DIR}/face_landmarker.task`, delegate: 'CPU' },
            outputFaceBlendshapes: true,
            outputFacialTransformationMatrixes: true,
            runningMode: 'VIDEO',
            numFaces: 1,
          });
        }
        if (cancelled) {
          instance.close();
          return;
        }
        landmarkerRef.current = instance;
        setLandmarkerStatus('ready');
      } catch {
        if (!cancelled) setLandmarkerStatus('error');
      }
    })();
    return () => {
      cancelled = true;
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
    };
  }, []);

  const stop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    if (fallbackVideoRef.current) fallbackVideoRef.current.srcObject = null;
    setReading(null);
    setCameraState({ kind: 'idle' });
  }, []);

  const start = useCallback(async () => {
    if (cameraState.kind === 'running' || landmarkerStatus !== 'ready') return;
    setCameraState({ kind: 'loading' });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
      });
      streamRef.current = stream;
      setDeviceLabel(stream.getVideoTracks()[0]?.label ?? null);
      // The drawer preview can be closed while monitoring still runs; always
      // infer from a detached element and mirror the stream into the visible
      // preview when one is mounted.
      const video =
        fallbackVideoRef.current ?? (fallbackVideoRef.current = document.createElement('video'));
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      const preview = videoRef.current;
      if (preview) {
        preview.muted = true;
        preview.playsInline = true;
        preview.srcObject = stream;
        void preview.play().catch(() => undefined);
      }
      await video.play();
      setCameraState({ kind: 'running' });
      let lastEmit = 0;
      let previousAt = 0;
      const loop = () => {
        const landmarker = landmarkerRef.current;
        const v = fallbackVideoRef.current;
        if (!landmarker || !v || v.readyState < 2) {
          rafRef.current = requestAnimationFrame(loop);
          return;
        }
        const now = performance.now();
        const at = Date.now();
        let face: FaceReading | null = null;
        try {
          const result = landmarker.detectForVideo(v, now);
          face = readFace(
            result.faceLandmarks?.[0],
            result.facialTransformationMatrixes?.[0],
            result.faceBlendshapes?.[0]?.categories ?? [],
            MIRRORED,
          );
        } catch {
          face = null;
        }
        if (at - lastEmit >= SAMPLE_INTERVAL_MS) {
          const elapsed = previousAt ? (at - previousAt) / 1000 : SAMPLE_INTERVAL_MS / 1000;
          const fps = Math.min(30, Math.max(1, elapsed > 0 ? 1 / elapsed : 10));
          previousAt = at;
          lastEmit = at;
          setReading(face);
          onFrame.current?.({ reading: face, fps, at });
        }
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    } catch (err: unknown) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      const name = err instanceof Error ? err.name : '';
      const reason: Extract<CameraState, { kind: 'error' }>['reason'] =
        name === 'NotAllowedError' ? 'denied' : name === 'NotFoundError' ? 'camera' : 'in-use';
      setCameraState({ kind: 'error', reason });
    }
  }, [cameraState.kind, landmarkerStatus]);

  useEffect(() => stop, [stop]);

  const attach = useCallback((video: HTMLVideoElement | null) => {
    const stream = streamRef.current;
    if (!video || !stream || video.srcObject === stream) return;
    video.srcObject = stream;
    void video.play().catch(() => undefined);
  }, []);

  return {
    state: cameraState,
    landmarker: landmarkerStatus,
    reading,
    deviceLabel,
    videoRef,
    attach,
    start,
    stop,
  };
}
