import { expect, test } from '@playwright/test';

test.describe('ADR 0021 local assets @smoke', () => {
  test.skip(
    process.env.SIGLIP_LOCAL_EVALUATION !== '1',
    'Requires explicitly staged checksum-verified evaluation artifacts',
  );
  for (const failure of ['none', 'graph', 'wasm'] as const)
    test('PRV-09: ' + failure, async ({ context, page, baseURL }) => {
      test.setTimeout(90000);
      const origin = new URL(baseURL!).origin,
        external: string[] = [],
        paths = new Set<string>();
      context.on('request', (req) => {
        if (/^https?:/.test(req.url()) && new URL(req.url()).origin !== origin)
          external.push(new URL(req.url()).origin);
      });
      await context.route('**/*', (route) => {
        const u = new URL(route.request().url());
        if (u.origin !== origin) return route.abort();
        paths.add(u.pathname);
        if (
          (failure === 'graph' && u.pathname.endsWith('.onnx')) ||
          (failure === 'wasm' && u.pathname.endsWith('.wasm'))
        )
          return route.fulfill({ status: 404, body: '' });
        return route.continue();
      });
      await page.goto('/en');
      const runWorker = () =>
        page.evaluate(async () => {
          const worker = new Worker('/models/screen-siglip-v1/worker.js', { type: 'module' });
          function send(input: 'INIT' | Blob) {
            return new Promise<string>((resolve, reject) => {
              worker.onmessage = (e) => resolve(e.data);
              worker.onerror = () => reject(new Error('worker script did not load'));
              worker.postMessage(input);
            });
          }
          try {
            const sequence = [await send('INIT')];
            if (sequence[0] !== 'LOADED') return sequence;
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = 224;
            const ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('Canvas unavailable');
            for (const color of ['black', 'black', 'white', 'white']) {
              ctx.fillStyle = color;
              ctx.fillRect(0, 0, 224, 224);
              const frame = await new Promise<Blob>((resolve, reject) =>
                canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No fixture')))),
              );
              sequence.push(await send(frame));
            }
            return sequence;
          } finally {
            worker.terminate();
          }
        });
      const statuses = await runWorker();
      if (failure === 'none') {
        expect(statuses.slice(0, 3)).toEqual(['LOADED', 'READY', 'READY']);
        expect(statuses.slice(3).sort()).toEqual(['CHANGE', 'READY']);
        // A fresh worker in the same browser context must not reuse any visual evidence.
        const restart = await runWorker();
        expect(restart.slice(0, 3)).toEqual(['LOADED', 'READY', 'READY']);
        expect(restart.slice(3).sort()).toEqual(['CHANGE', 'READY']);
        expect([...paths].some((p) => p.endsWith('.onnx'))).toBe(true);
        expect([...paths].some((p) => p.endsWith('.wasm'))).toBe(true);
      } else expect(statuses).toEqual(['UNAVAILABLE']);
      expect(external).toEqual([]);
    });
});
