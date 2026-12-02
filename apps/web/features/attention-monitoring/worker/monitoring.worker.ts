import { extractFace } from './face-extract';
import type { WorkerInMessage, WorkerOutMessage } from './types';
import type { SignalFrame } from '../engine/types';

declare function importScripts(...urls: string[]): void;

/* eslint-disable @typescript-eslint/no-explicit-any -- MediaPipe loaded via importScripts has no TS types */
let landmarker: any = null;
let lastT = 0;
let frameCount = 0;
let fpsWindowStart = 0;
let currentFps = 0;

function post(msg: WorkerOutMessage) {
  (self as unknown as Worker).postMessage(msg);
}

async function init(wasmPath: string, modelPath: string, preferredDelegate: 'GPU' | 'CPU') {
  try {
    importScripts(`${wasmPath}/vision_bundle.js`);
    const vision = (self as unknown as Record<string, any>).vision;

    const filesetResolver = await vision.FilesetResolver.forVisionTasks(wasmPath);

    let delegate = preferredDelegate;
    try {
      landmarker = await vision.FaceLandmarker.createFromOptions(filesetResolver, {
        baseOptions: {
          modelAssetPath: modelPath,
          delegate: preferredDelegate,
        },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFacialTransformationMatrixes: true,
        outputFaceBlendshapes: false,
      });
    } catch {
      if (preferredDelegate === 'GPU') {
        delegate = 'CPU';
        landmarker = await vision.FaceLandmarker.createFromOptions(filesetResolver, {
          baseOptions: {
            modelAssetPath: modelPath,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFacialTransformationMatrixes: true,
          outputFaceBlendshapes: false,
        });
      } else {
        throw new Error('Failed to create FaceLandmarker with CPU delegate');
      }
    }

    fpsWindowStart = performance.now();
    frameCount = 0;
    post({ type: 'ready', delegate });
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
}

function processFrame(frame: VideoFrame | ImageBitmap, t: number) {
  if (!landmarker) {
    if (frame instanceof VideoFrame) frame.close();
    return;
  }

  if (t <= lastT) {
    if (frame instanceof VideoFrame) frame.close();
    return;
  }
  lastT = t;

  try {
    const result = landmarker.detectForVideo(frame, Math.round(t));

    frameCount++;
    const elapsed = performance.now() - fpsWindowStart;
    if (elapsed >= 1000) {
      currentFps = (frameCount / elapsed) * 1000;
      frameCount = 0;
      fpsWindowStart = performance.now();
    }

    const signal = extractFace(
      result.faceLandmarks ?? [],
      result.facialTransformationMatrixes ?? [],
    );

    const sf: SignalFrame = {
      t,
      source: 'WEBCAM',
      face: signal,
      hands: null,
      phoneDetected: null,
      fps: currentFps,
    };

    post({ type: 'signal', frame: sf });
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  } finally {
    if (frame instanceof VideoFrame) frame.close();
  }
}

function stop() {
  if (landmarker) {
    landmarker.close();
    landmarker = null;
  }
  post({ type: 'stopped' });
}

self.onmessage = (e: MessageEvent<WorkerInMessage>) => {
  const msg = e.data;
  switch (msg.type) {
    case 'init':
      init(msg.wasmPath, msg.modelPath, msg.delegate);
      break;
    case 'process':
      processFrame(msg.frame, msg.t);
      break;
    case 'stop':
      stop();
      break;
  }
};
