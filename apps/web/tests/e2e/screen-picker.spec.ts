import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { build } from 'esbuild';
import { SCREEN_MAX_BYTES } from '@fokuslah/shared';
import type * as Capture from '../../features/screen-monitoring/capture/display-share';

// Isolated Chromium device, not a production readiness bypass. Exercise the native picker/stop
// without reading its pixels. Only the stream from our synthetic canvas is ever sampled.
const title = 'Fokuslah synthetic capture fixture';
test.use({
  launchOptions: {
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream=display-media-type=browser',
      '--auto-select-tab-capture-source-by-title=' + title,
    ],
  },
  video: 'off',
  trace: 'off',
  screenshot: 'off',
});
test('Chromium opens and stops a native share, then encodes only synthetic canvas pixels', async ({
  page,
}) => {
  const compiled = await build({
    entryPoints: [resolve(__dirname, '../../features/screen-monitoring/capture/display-share.ts')],
    format: 'iife',
    globalName: 'captureHarness',
    bundle: true,
    platform: 'browser',
    write: false,
  });
  const bundle = compiled.outputFiles[0];
  if (!bundle) throw new Error('No capture test bundle');
  const origin = 'http://127.0.0.1:3317';
  const outside: string[] = [];
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) {
      outside.push(url.origin);
      return route.abort();
    }
    if (url.pathname === '/bundle.js')
      return route.fulfill({ contentType: 'application/javascript', body: bundle.text });
    if (url.pathname !== '/fixture') return route.fulfill({ status: 404, body: '' });
    return route.fulfill({
      contentType: 'text/html',
      headers: {
        'Content-Security-Policy': "default-src 'none'; script-src 'self'; connect-src 'none'",
        'Cache-Control': 'no-store',
      },
      body:
        '<!DOCTYPE html><title>' +
        title +
        '</title><button>Share synthetic tab</button><output></output><script src="/bundle.js"></script>',
    });
  });
  // The capturing tab is excluded; give the isolated browser a separate synthetic target.
  const source = await page.context().newPage();
  await source.setContent('<title>' + title + '</title><p>Synthetic source</p>');
  await page.goto(origin + '/fixture');
  await page.evaluate(() => {
    document.title = 'Share controls';
  });
  await page.bringToFront();
  await page.evaluate((maxBytes) => {
    const { captureHarness } = window as unknown as { captureHarness: typeof Capture };
    const output = document.querySelector('output');
    document.querySelector('button')?.addEventListener(
      'click',
      async () => {
        let share: Awaited<ReturnType<typeof captureHarness.openScreenShare>> | undefined;
        try {
          share = await captureHarness.openScreenShare({ allowed: () => true, onEnded: () => {} });
          if (!share.isLive()) throw new Error('No native share');
          share.stop();
          if (share.isLive()) throw new Error('Native track still live');
          const canvas = document.createElement('canvas');
          canvas.width = 1400;
          canvas.height = 800;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('No canvas');
          const stream = canvas.captureStream(4);
          const paint = window.setInterval(
            () => ctx.fillRect(0, 0, canvas.width, canvas.height),
            100,
          );
          try {
            Object.defineProperty(navigator.mediaDevices, 'getDisplayMedia', {
              configurable: true,
              value: async () => stream,
            });
            share = await captureHarness.openScreenShare({
              allowed: () => true,
              onEnded: () => {},
            });
            const blob = await share.capture(AbortSignal.timeout(8000));
            const valid = blob.type === 'image/jpeg' && blob.size > 0 && blob.size <= maxBytes;
            share.stop();
            if (output) output.value = JSON.stringify({ valid, stopped: !share.isLive() });
          } finally {
            window.clearInterval(paint);
            stream.getTracks().forEach((track) => track.stop());
            canvas.width = canvas.height = 0;
            Reflect.deleteProperty(navigator.mediaDevices, 'getDisplayMedia');
          }
        } catch (error) {
          if (output)
            output.value =
              'Capture did not complete: ' + (error instanceof Error ? error.name : 'unknown');
        } finally {
          share?.stop();
        }
      },
      { once: true },
    );
  }, SCREEN_MAX_BYTES);
  await page.getByRole('button', { name: 'Share synthetic tab' }).click();
  await expect(page.locator('output')).toHaveText('{"valid":true,"stopped":true}', {
    timeout: 15_000,
  });
  expect(outside).toEqual([]);
});
