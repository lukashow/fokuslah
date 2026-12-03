// Synthetic-only browser fixture; never imported by the web app.
import { ModelFreeChange } from '../features/screen-monitoring/capture/model-free-change';
import { createModelFreeDetector } from '../features/screen-monitoring/capture/model-free-detector';
import { ScreenCadence } from '../features/screen-monitoring/capture/cadence';

export async function verify() {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw Error('No canvas');
  const captureTimes: number[] = [],
    cadence = new ScreenCadence(),
    t0 = performance.now();
  let changes = 0,
    reads = 0,
    ready = 0,
    dispatches = 0;
  const abort = new AbortController();
  const capture = async (signal: AbortSignal) => {
    if (signal.aborted) throw Error('Stale probe');
    reads++;
    const start = performance.now();
    ctx.fillStyle = reads === 1 ? '#222' : '#ddd';
    ctx.fillRect(0, 0, 960, 540);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(Error('No JPEG'))), 'image/jpeg', 0.6),
    );
    captureTimes.push(performance.now() - start);
    return blob;
  };
  const detector = createModelFreeDetector(capture, () => new Worker('/worker.js'));
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  try {
    detector.watch(abort.signal, (e) => {
      if (e === 'READY') ready++;
      if (e === 'CHANGE') {
        changes++;
        cadence.change();
      }
    });
    while (performance.now() - t0 < 16000 && (ready < 4 || dispatches < 2)) {
      if (cadence.take(performance.now())) dispatches++;
      await sleep(50);
    }
    abort.abort();
    const last = reads;
    await sleep(2100);
    if (ready < 4 || changes !== 1 || dispatches !== 2 || reads !== last)
      throw Error('Worker/cadence/teardown mismatch: ' + [ready, changes, dispatches, reads, last]);
    const kernel: number[] = [],
      readback: number[] = [],
      resize: number[] = [],
      handoff: number[] = [],
      total: number[] = [];
    const small = new OffscreenCanvas(32, 18),
      target = small.getContext('2d', { willReadFrequently: true });
    if (!target) throw Error('No offscreen canvas');
    const probe = new ModelFreeChange();
    for (let i = 0; i < 200; i++) {
      const start = performance.now();
      target.drawImage(canvas, 0, 0, 32, 18);
      const t = performance.now(),
        rgba = target.getImageData(0, 0, 32, 18).data;
      const k = performance.now();
      probe.observe(rgba, k);
      const end = performance.now();
      rgba.fill(0);
      resize.push(t - start);
      readback.push(k - t);
      kernel.push(end - k);
    }
    // Measure actual synthetic capture -> worker reply; measure empty-message round trip separately.
    const worker = new Worker('/worker.js'),
      echo = new Worker('/echo.js');
    const send = (w: Worker, data: unknown) =>
      new Promise<unknown>((resolve, reject) => {
        const clear = () => {
          clearTimeout(timer);
          w.onmessage = w.onerror = w.onmessageerror = null;
        };
        const fail = () => {
          clear();
          reject(Error('Worker unavailable or stalled'));
        };
        const timer = setTimeout(fail, 5000);
        w.onmessage = (e) => {
          clear();
          resolve(e.data);
        };
        w.onerror = w.onmessageerror = fail;
        try {
          w.postMessage(data);
        } catch {
          fail();
        }
      });
    try {
      if ((await send(worker, 'INIT')) !== 'LOADED') throw Error('Worker failed');
      for (let i = 0; i < 40; i++) {
        const t = performance.now();
        await send(echo, 0);
        handoff.push(performance.now() - t);
        const start = performance.now(),
          blob = await capture(new AbortController().signal);
        if ((await send(worker, blob)) !== 'READY') throw Error('Unexpected synthetic response');
        total.push(performance.now() - start);
      }
    } finally {
      worker.terminate();
      echo.terminate();
    }
    const percentile = (a: number[], p: number) =>
      a.slice().sort((x, y) => x - y)[Math.ceil(a.length * p) - 1];
    const stats = (a: number[]) => ({ p50: percentile(a, 0.5), p95: percentile(a, 0.95) });
    return {
      changes,
      dispatches,
      metricsMs: {
        kernel: stats(kernel),
        resize: stats(resize),
        readback: stats(readback),
        messageRoundTrip: stats(handoff),
        syntheticCaptureEncode: stats(captureTimes),
        captureToWorkerReply: stats(total),
      },
    };
  } finally {
    abort.abort();
    canvas.width = canvas.height = 0;
  }
}
