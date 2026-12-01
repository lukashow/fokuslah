// SPIKE M3-01 (never merged): classic worker built by esbuild to one IIFE.
// Loads MediaPipe's IIFE bundle with importScripts and runs the Face Landmarker.
type WorkerScope = {
  postMessage(message: unknown): void;
  importScripts(...urls: string[]): void;
  onmessage: ((event: MessageEvent) => void) | null;
};
const scope = self as unknown as WorkerScope;

type FaceLandmarkerLike = {
  detectForVideo(image: ImageBitmap | VideoFrame, timestamp: number): { faceLandmarks: unknown[] };
};
type VisionGlobal = {
  FilesetResolver: { forVisionTasks(path: string): Promise<unknown> };
  FaceLandmarker: {
    createFromOptions(files: unknown, options: Record<string, unknown>): Promise<FaceLandmarkerLike>;
  };
};

type Inbound =
  | { type: 'init'; origin: string; delegate: 'GPU' | 'CPU' }
  | { type: 'frame'; frame: ImageBitmap | VideoFrame; t: number }
  | { type: 'tick'; fps: number }
  | { type: 'stop-tick' };

let landmarker: FaceLandmarkerLike | undefined;
let busy = false;
let lastTs = 0;
let tick: ReturnType<typeof setInterval> | undefined;

async function init(origin: string, delegate: 'GPU' | 'CPU') {
  const started = performance.now();
  try {
    scope.importScripts(origin + '/models/vision_bundle.js');
  } catch (error) {
    scope.postMessage({ type: 'init-error', stage: 'importScripts', message: String(error) });
    return;
  }
  const vision = (self as unknown as { Vision?: VisionGlobal }).Vision;
  if (!vision) {
    scope.postMessage({ type: 'init-error', stage: 'global', message: 'Vision global missing' });
    return;
  }
  const files = await vision.FilesetResolver.forVisionTasks(origin + '/models/wasm');
  const create = (d: 'GPU' | 'CPU') =>
    vision.FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: origin + '/models/face_landmarker.task', delegate: d },
      runningMode: 'VIDEO',
      numFaces: 1,
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: true,
    });
  let used = delegate;
  try {
    landmarker = await create(delegate);
  } catch (error) {
    if (delegate === 'CPU') {
      scope.postMessage({ type: 'init-error', stage: 'create', message: String(error) });
      return;
    }
    used = 'CPU';
    landmarker = await create('CPU');
  }
  scope.postMessage({ type: 'ready', delegate: used, ms: performance.now() - started });
}

function run(frame: ImageBitmap | VideoFrame, t: number) {
  if (!landmarker || busy) {
    frame.close();
    scope.postMessage({ type: 'dropped', t });
    return;
  }
  busy = true;
  const started = performance.now();
  try {
    const ts = Math.max(lastTs + 1, Math.round(t));
    lastTs = ts;
    const result = landmarker.detectForVideo(frame, ts);
    scope.postMessage({
      type: 'result',
      t,
      ms: performance.now() - started,
      face: result.faceLandmarks.length > 0,
    });
  } catch (error) {
    scope.postMessage({ type: 'frame-error', message: String(error) });
  } finally {
    frame.close();
    busy = false;
  }
}

scope.onmessage = (event: MessageEvent) => {
  const message = event.data as Inbound;
  if (message.type === 'init') void init(message.origin, message.delegate);
  else if (message.type === 'frame') run(message.frame, message.t);
  else if (message.type === 'tick') {
    if (tick) clearInterval(tick);
    // Worker-owned tick: not subject to hidden-tab intensive throttling of the page.
    tick = setInterval(() => scope.postMessage({ type: 'grab' }), 1000 / message.fps);
  } else if (message.type === 'stop-tick' && tick) {
    clearInterval(tick);
    tick = undefined;
  }
};
