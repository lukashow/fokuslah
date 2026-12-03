// Local QA: model-free worker, no server, no user display or camera. Run from apps/web.
import { build } from 'esbuild';
import { chromium, firefox } from '@playwright/test';
const bundle = async (entry, format) =>
  (
    await build({
      entryPoints: [entry],
      bundle: true,
      write: false,
      platform: 'browser',
      format,
      target: 'es2022',
    })
  ).outputFiles[0].text;
const harness = await bundle('tools/visual-probe-fixture.ts', 'esm');
const worker = await bundle('features/screen-monitoring/capture/model-free.worker.ts', 'iife');
const assets = new Map([
  ['/', ['text/html', '<!doctype html><meta charset="utf-8"><title>Synthetic evaluation</title>']],
  ['/fixture.js', ['application/javascript', harness]],
  ['/worker.js', ['application/javascript', worker]],
  ['/echo.js', ['application/javascript', 'onmessage=()=>postMessage(0)']],
]);
for (const name of process.argv.slice(2).length
  ? process.argv.slice(2)
  : ['chrome', 'msedge', 'firefox']) {
  if (!['chrome', 'msedge', 'firefox', 'chromium'].includes(name)) throw Error('Unknown browser');
  const browser =
    name === 'firefox'
      ? await firefox.launch()
      : await chromium.launch(name === 'chromium' ? {} : { channel: name });
  try {
    const page = await browser.newPage();
    const unexpected = [];
    await page.context().route('**/*', async (route) => {
      const url = new URL(route.request().url()),
        asset = assets.get(url.pathname);
      if (url.origin !== 'http://127.0.0.1:8099' || !asset) {
        unexpected.push(url.pathname);
        return route.abort();
      }
      return route.fulfill({ contentType: asset[0], body: asset[1] });
    });
    await page.goto('http://127.0.0.1:8099/');
    const result = await page.evaluate(async () => (await import('/fixture.js')).verify());
    if (unexpected.length) throw Error('Unexpected asset request');
    process.stdout.write(
      JSON.stringify({
        browser: name,
        version: browser.version(),
        fixture: 'synthetic-visible-camera-off',
        ...result,
      }) + '\n',
    );
  } finally {
    await browser.close();
  }
}
