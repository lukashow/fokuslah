import { makeSketch, VisualChange } from './visual-change';

const root = '/models/screen-siglip-v1/';
type Library = typeof import('@huggingface/transformers');
let expiry: ReturnType<typeof setTimeout>;
const change = new VisualChange(
    () => performance.now(),
    (ttl) => {
      clearTimeout(expiry);
      expiry = setTimeout(() => change.purge(), ttl);
    },
  ),
  sketch = makeSketch();
const reply = (status: 'LOADED' | 'READY' | 'CHANGE' | 'UNAVAILABLE') => self.postMessage(status);
async function initialize() {
  // Build tooling stages an immutable allowlist. Deny redirects and arbitrary model/shard requests.
  const files = new Set(
    [
      'models/siglip/config.json',
      'models/siglip/preprocessor_config.json',
      'models/siglip/onnx/vision_model_quantized.onnx',
      'ort.wasm',
      'ort.mjs',
    ].map((p) => new URL(root + p, location.origin).href),
  );
  const fetchLocal = self.fetch.bind(self);
  self.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString(), location.href);
    if (!files.has(url.href)) return Promise.reject(new Error('Unlisted asset'));
    return fetchLocal(input, {
      ...init,
      redirect: 'error',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
  };
  const moduleUrl = root + 'transformers.mjs';
  const { env, LogLevel, RawImage, AutoImageProcessor, SiglipVisionModel }: Library = await import(
    moduleUrl
  );
  env.logLevel = LogLevel.NONE;
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  env.localModelPath = root + 'models/';
  env.useBrowserCache = false;
  env.useWasmCache = false;
  const wasm = env.backends.onnx.wasm;
  if (!wasm) throw new Error('WASM unavailable');
  wasm.numThreads = 1;
  wasm.proxy = false;
  wasm.wasmPaths = {
    mjs: location.origin + root + 'ort.mjs',
    wasm: location.origin + root + 'ort.wasm',
  };
  const processor = await AutoImageProcessor.from_pretrained('siglip', { local_files_only: true });
  const model = await SiglipVisionModel.from_pretrained('siglip', {
    local_files_only: true,
    device: 'wasm',
    dtype: 'q8',
  });
  return async (blob: Blob) => {
    const bmp = await createImageBitmap(blob, { resizeWidth: 224, resizeHeight: 224 });
    const canvas = new OffscreenCanvas(8, 8);
    try {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(bmp, 0, 0, 8, 8);
      const pixel = sketch.pixel(ctx.getImageData(0, 0, 8, 8).data);
      if (!change.needsInference(pixel)) return false;
      canvas.width = 224;
      canvas.height = 224;
      ctx.drawImage(bmp, 0, 0, 224, 224);
      const image = new RawImage(ctx.getImageData(0, 0, 224, 224).data, 224, 224, 4);
      const inputs = await processor(image);
      try {
        const outputs = await model(inputs);
        try {
          const pooled = outputs.pooler_output;
          if (String(pooled?.dims) !== '1,768' || !(pooled.data instanceof Float32Array))
            throw new Error('Unexpected model output');
          return change.observe(pixel, sketch.semantic(pooled.data));
        } finally {
          for (const value of Object.values(outputs))
            if (
              value &&
              typeof value === 'object' &&
              'dispose' in value &&
              typeof value.dispose === 'function'
            )
              value.dispose();
        }
      } finally {
        inputs.pixel_values.dispose();
      }
    } finally {
      bmp.close();
      canvas.width = canvas.height = 0;
    }
  };
}
let infer: Awaited<ReturnType<typeof initialize>> | undefined;
let busy = false;
self.onmessage = async ({ data }: MessageEvent<unknown>) => {
  if (busy) return;
  busy = true;
  try {
    if (!infer && data === 'INIT') {
      infer = await initialize();
      reply('LOADED');
    } else if (infer && data instanceof Blob) reply((await infer(data)) ? 'CHANGE' : 'READY');
    else throw new Error('Invalid detector input');
  } catch {
    reply('UNAVAILABLE');
  } finally {
    busy = false;
  }
};
