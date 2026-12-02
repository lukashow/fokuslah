import { test, expect } from '@playwright/test';
import en from '../../messages/en.json';

const userId = '40000000-0000-4000-8000-000000000001';
const profileId = '50000000-0000-4000-8000-000000000001';
const user = { id: userId, role: 'USER', displayName: 'Test' };

/** Fake worker script served in place of the real monitoring worker. */
const FAKE_WORKER_SCRIPT = `
  let signalInterval = null;
  self.onmessage = function(e) {
    const msg = e.data;
    if (!msg || !msg.type) return;
    if (msg.type === 'init') {
      setTimeout(() => {
        self.postMessage({ type: 'ready', delegate: 'GPU' });
        signalInterval = setInterval(() => {
          self.postMessage({
            type: 'signal',
            frame: {
              t: performance.now() + performance.timeOrigin,
              source: 'WEBCAM',
              face: {
                present: true,
                yawDeg: (Math.random() - 0.5) * 10,
                pitchDeg: (Math.random() - 0.5) * 10,
                gaze: { x: 0.5 + (Math.random() - 0.5) * 0.1, y: 0.5 + (Math.random() - 0.5) * 0.1 },
              },
              hands: null,
              phoneDetected: null,
              fps: 10,
            },
          });
        }, 50);
      }, 50);
    } else if (msg.type === 'stop') {
      if (signalInterval) { clearInterval(signalInterval); signalInterval = null; }
      self.postMessage({ type: 'stopped' });
    }
  };
`;

/**
 * addInitScript that:
 * 1. Mocks getUserMedia with a canvas-based fake stream
 * 2. Overrides the Worker constructor to intercept the monitoring worker
 *    and replace it with our fake script (via Blob URL)
 */
const INIT_SCRIPT = `
  // --- Camera mock ---
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');
  if (ctx) { ctx.fillStyle = '#333'; ctx.fillRect(0, 0, 640, 480); }
  const fakeStream = canvas.captureStream(10);
  if (navigator.mediaDevices) {
    navigator.mediaDevices.getUserMedia = async () => fakeStream;
  }
  if (typeof createImageBitmap === 'function') {
    const origBitmap = createImageBitmap;
    window.createImageBitmap = async function(source) {
      try { return await origBitmap(source); } catch { return await origBitmap(canvas); }
    };
  }

  // --- Worker override ---
  const FAKE_WORKER_CODE = ${JSON.stringify(FAKE_WORKER_SCRIPT)};
  const OriginalWorker = globalThis.Worker;
  globalThis.Worker = function PatchedWorker(urlOrString, opts) {
    if (opts && opts.name === 'monitoring') {
      console.log('[E2E] Intercepted monitoring Worker, serving fake');
      const blob = new Blob([FAKE_WORKER_CODE], { type: 'application/javascript' });
      const blobUrl = URL.createObjectURL(blob);
      const w = new OriginalWorker(blobUrl, { type: 'classic', name: 'monitoring' });
      // Clean up the blob URL after a short delay
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
      return w;
    }
    return new OriginalWorker(urlOrString, opts);
  };
  globalThis.Worker.prototype = OriginalWorker.prototype;
  Object.defineProperty(globalThis.Worker, 'name', { value: 'Worker' });
`;

test('M3-03 calibration wizard completes FACE+GAZE flow and saves profile', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(60_000);
  const origin = new URL(baseURL ?? '').origin;

  // Auth cookie so the app treats us as logged in
  await page.context().addCookies([{ url: origin, name: 'fk_auth', value: '1' }]);

  // Camera mock + Worker override via addInitScript (runs before any page script)
  await page.addInitScript(INIT_SCRIPT);

  // Track external requests (PRV-01: no third-party)
  const external: string[] = [];
  page.context().on('request', (r) => {
    const url = new URL(r.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (url.origin === origin) return;
    if (url.origin === 'http://127.0.0.1:4317') return;
    external.push(url.origin + url.pathname);
  });

  let profileCreated = false;

  // API mocks
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url()).pathname.slice('/api/v1'.length);
    const method = route.request().method();
    const send = (json: unknown) => route.fulfill({ json });

    if (url === '/auth/refresh') {
      return send({
        accessToken: 'test',
        accessTokenExpiresAt: '2099-01-01T00:00:00.000Z',
        user,
      });
    }
    if (url === '/users/me') return send(user);
    if (url === '/notifications/unread-count') return send({ count: 0 });

    if (url === '/calibration-profiles' && method === 'POST') {
      profileCreated = true;
      const body = route.request().postDataJSON();
      return send({
        id: profileId,
        userId,
        name: body.name ?? 'Default',
        cameraSource: body.cameraSource ?? 'WEBCAM',
        components: body.components ?? ['FACE', 'GAZE'],
        algorithmVersion: body.algorithmVersion ?? 1,
        headBounds: body.headBounds ?? null,
        gazeBounds: body.gazeBounds ?? null,
        isDefault: body.isDefault ?? true,
        lastValidatedAt: null,
        createdAt: '2026-12-02T10:00:00.000Z',
        updatedAt: '2026-12-02T10:00:00.000Z',
      });
    }

    if (url === '/calibration-profiles' && method === 'GET') {
      return send([]);
    }

    return route.continue();
  });

  // Navigate to the calibration page
  await page.goto('/en/focus/calibrate');

  // Step 1: Setup — should see the title and start button
  await expect(page.getByRole('heading', { name: en.calibration.wizard.title })).toBeVisible();
  await expect(page.getByText(en.calibration.wizard.setupInfo)).toBeVisible();

  // Click "Start camera"
  await page.getByRole('button', { name: en.calibration.wizard.startCamera }).click();

  // Step 2: Face check — wait for face detected indicator
  // Give it extra time since the worker needs to init and start emitting
  await expect(page.getByText(en.calibration.wizard.faceOk)).toBeVisible({ timeout: 10_000 });

  // Click Continue
  await page.getByRole('button', { name: en.calibration.wizard.continue }).click();

  // Step 3: Head calibration — should cycle through center, left, right, up, down
  // Each step holds for CALIBRATION_HEAD_HOLD_MS (2000ms). Wait for the head-center text first.
  await expect(page.getByText(en.calibration.wizard.headCenter)).toBeVisible({ timeout: 3000 });

  // Wait for head-left (after 2s hold)
  await expect(
    page.getByText(en.calibration.wizard.headDirection.left),
  ).toBeVisible({ timeout: 5000 });

  // Wait for head-right
  await expect(
    page.getByText(en.calibration.wizard.headDirection.right),
  ).toBeVisible({ timeout: 5000 });

  // Wait for head-up
  await expect(
    page.getByText(en.calibration.wizard.headDirection.up),
  ).toBeVisible({ timeout: 5000 });

  // Wait for head-down
  await expect(
    page.getByText(en.calibration.wizard.headDirection.down),
  ).toBeVisible({ timeout: 5000 });

  // Step 4: Gaze intro — Click Continue to start gaze calibration
  await expect(page.getByText(en.calibration.wizard.gazeIntro)).toBeVisible({ timeout: 5000 });
  await page.getByRole('button', { name: en.calibration.wizard.continue }).click();

  // Gaze calibration — TL, TR, BL, BR (2s each)
  await expect(
    page.getByText(en.calibration.wizard.gazeCorner.TL),
  ).toBeVisible({ timeout: 3000 });

  await expect(
    page.getByText(en.calibration.wizard.gazeCorner.TR),
  ).toBeVisible({ timeout: 5000 });

  await expect(
    page.getByText(en.calibration.wizard.gazeCorner.BL),
  ).toBeVisible({ timeout: 5000 });

  await expect(
    page.getByText(en.calibration.wizard.gazeCorner.BR),
  ).toBeVisible({ timeout: 5000 });

  // Step 5+6: Saving transitions to Done very fast with a mocked API,
  // so wait for Done directly (saving may flash too quickly to catch).
  await expect(page.getByText(en.calibration.wizard.done)).toBeVisible({ timeout: 10_000 });

  // Verify the profile was saved via API
  expect(profileCreated).toBe(true);

  // PRV-01: no external requests
  expect(external).toEqual([]);
});
