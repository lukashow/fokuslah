import { ModelFreeChange } from './model-free-change';

// Constructed only by the synthetic evaluation harness until independent clearance.
// No camera, network, model loader or storage; terminating the worker drops the basis.
let detector: ModelFreeChange | undefined;
let busy = false;
let expiry: ReturnType<typeof setTimeout>;
self.onmessage = async ({ data }: MessageEvent<unknown>) => {
  if (data === 'INIT' && !detector) {
    if (typeof OffscreenCanvas !== 'function' || typeof createImageBitmap !== 'function') {
      self.postMessage('UNAVAILABLE');
      return;
    }
    detector = new ModelFreeChange(undefined, (ttl) => {
      clearTimeout(expiry);
      expiry = setTimeout(() => detector?.purge(), ttl);
    });
    self.postMessage('LOADED');
    return;
  }
  if (!detector || busy || !(data instanceof Blob)) {
    self.postMessage('UNAVAILABLE');
    return;
  }
  busy = true;
  let bitmap: ImageBitmap | undefined, canvas: OffscreenCanvas | undefined;
  let pixels: Uint8ClampedArray | undefined;
  try {
    bitmap = await createImageBitmap(data);
    canvas = new OffscreenCanvas(32, 18);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(bitmap, 0, 0, 32, 18);
    pixels = ctx.getImageData(0, 0, 32, 18).data;
    self.postMessage(detector.observe(pixels, performance.now()) ? 'CHANGE' : 'READY');
  } catch {
    detector.purge();
    self.postMessage('UNAVAILABLE');
  } finally {
    pixels?.fill(0);
    bitmap?.close();
    if (canvas) canvas.width = canvas.height = 0;
    busy = false;
  }
};
