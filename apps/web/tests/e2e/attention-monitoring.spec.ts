import { test, expect } from '@playwright/test';
import en from '../../messages/en.json';
import ms from '../../messages/ms.json';
import zh from '../../messages/zh-CN.json';

for (const [locale, m] of Object.entries({ en, ms, 'zh-CN': zh })) {
  test(
    'M3-05 ' + locale + ' violation overlay, status chips and auto-pause integration',
    async ({ page, baseURL }) => {
      const origin = new URL(baseURL ?? '').origin,
        external: string[] = [],
        distractionPosts: unknown[] = [],
        autoPausePosts: unknown[] = [];
      const id = '50000000-0000-4000-8000-000000000001',
        user = { id, role: 'USER', displayName: 'Test' };
      const at = new Date().toISOString();
      await page.context().addCookies([{ url: origin, name: 'fk_auth', value: '1' }]);

      // Stub getUserMedia with a canvas-based MediaStream and override Worker for
      // the monitoring pipeline so it emits face-absent signals, triggering the
      // ViolationEngine without real camera or MediaPipe WASM.
      await page.addInitScript(() => {
        const OriginalWorker = globalThis.Worker;
        globalThis.Worker = class FakeMonitoringWorker extends EventTarget {
          onmessage: ((ev: MessageEvent) => void) | null = null;
          onerror: ((ev: Event) => void) | null = null;

          constructor(url: string | URL, opts?: WorkerOptions) {
            super();
            if ((opts?.name ?? '') !== 'monitoring') {
              return new OriginalWorker(url, opts) as unknown as FakeMonitoringWorker;
            }
          }

          postMessage(msg: { type: string }) {
            if (msg.type === 'init') {
              // Respond 'ready' asynchronously
              queueMicrotask(() => {
                this.onmessage?.(new MessageEvent('message', {
                  data: { type: 'ready', delegate: 'CPU' },
                }));
              });
            }
            if (msg.type === 'process') {
              // Respond with a face-absent signal frame
              const now = performance.now() + performance.timeOrigin;
              queueMicrotask(() => {
                this.onmessage?.(new MessageEvent('message', {
                  data: {
                    type: 'signal',
                    frame: {
                      t: now,
                      source: 'WEBCAM',
                      face: { present: false },
                      hands: null,
                      phoneDetected: null,
                      fps: 30,
                    },
                  },
                }));
              });
            }
            if (msg.type === 'stop') {
              queueMicrotask(() => {
                this.onmessage?.(new MessageEvent('message', {
                  data: { type: 'stopped' },
                }));
              });
            }
          }

          terminate() {}
        } as unknown as typeof Worker;

        // Fake getUserMedia with a canvas-based stream
        Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
          value: async () => {
            const canvas = document.createElement('canvas');
            canvas.width = 640;
            canvas.height = 480;
            const ctx = canvas.getContext('2d')!;
            ctx.fillStyle = '#333';
            ctx.fillRect(0, 0, 640, 480);
            return canvas.captureStream(30);
          },
        });

        // Stub AudioContext to avoid chime errors
        globalThis.AudioContext = class FakeAudioContext {
          currentTime = 0;
          destination = {};
          state = 'running';
          createOscillator() {
            return {
              type: 'sine',
              frequency: { setValueAtTime() {} },
              connect() { return this; },
              start() {},
              stop() {},
              disconnect() {},
            };
          }
          createGain() {
            return {
              gain: { setValueAtTime() {}, linearRampToValueAtTime() {} },
              connect() { return this; },
              disconnect() {},
            };
          }
          close() { return Promise.resolve(); }
        } as unknown as typeof AudioContext;
      });

      const inspect = (value: string) => {
        const url = new URL(value);
        if (!['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) return;
        const ws = url.protocol === 'ws:' || url.protocol === 'wss:';
        if (url.protocol === 'ws:') url.protocol = 'http:';
        if (url.protocol === 'wss:') url.protocol = 'https:';
        if (url.origin === origin) return;
        if (
          url.origin === 'http://127.0.0.1:4317' &&
          url.pathname === '/socket.io/' &&
          url.searchParams.get('EIO') === '4' &&
          url.searchParams.get('transport') === (ws ? 'websocket' : 'polling')
        )
          return;
        external.push(url.origin + url.pathname);
      };
      page.context().on('request', (r) => inspect(r.url()));
      page.on('websocket', (socket) => inspect(socket.url()));

      await page.route('**/api/v1/**', async (route) => {
        const url = new URL(route.request().url()).pathname.slice('/api/v1'.length),
          method = route.request().method();
        const send = (json: unknown) => route.fulfill({ json });
        if (url === '/auth/refresh')
          return send({
            accessToken: 'test',
            accessTokenExpiresAt: '2099-01-01T00:00:00.000Z',
            user,
          });
        if (url === '/users/me') return send(user);
        if (url === '/tasks') return send({ items: [], total: 0 });
        if (url === '/focus-sessions/' + id)
          return send({
            session: {
              id,
              name: 'Deep Work',
              category: 'WORK',
              intendedActivity: null,
              tasks: [],
              currentTaskId: null,
              taskBlockId: null,
              status: 'ACTIVE',
              currentPhase: 'FOCUS',
              currentCycle: 1,
              plannedCycles: 4,
              runState: 'RUNNING',
              pauseReason: null,
              phaseStartedAt: at,
              phasePlannedSeconds: 1500,
              phaseElapsedSeconds: 0,
              runStateChangedAt: at,
              timerConfig: {
                focusMinutes: 25,
                shortBreakMinutes: 5,
                longBreakMinutes: 15,
                longBreakInterval: 4,
              },
              monitoringConfig: {
                components: ['FACE'],
                handSource: 'WEBCAM',
                violationGraceSeconds: 1,
                autoPauseOnViolation: true,
                handIdleThresholdSeconds: 15,
                screenHeartbeatSeconds: 60,
                alertTypes: ['OVERLAY', 'SOUND'],
              },
              isMonitored: true,
              calibrationProfileId: null,
              hostConnected: true,
              isHost: true,
              startedAt: at,
              endedAt: null,
              endReason: null,
              liveMetrics: {
                focusSeconds: 0,
                productiveSeconds: 0,
                productivityPercent: null,
                violationCount: 0,
                breakSeconds: 0,
                pausedSeconds: 0,
                plannedFocusSeconds: 1500,
                perTask: [],
              },
              serverTime: at,
            },
            distractions: [],
          });
        if (
          method === 'POST' &&
          url === '/focus-sessions/' + id + '/distractions'
        ) {
          distractionPosts.push(route.request().postDataJSON());
          return send({ accepted: 1 });
        }
        if (
          method === 'POST' &&
          url === '/focus-sessions/' + id + '/auto-pause'
        ) {
          autoPausePosts.push(route.request().postDataJSON());
          return send({
            session: {
              id,
              name: 'Deep Work',
              category: 'WORK',
              intendedActivity: null,
              tasks: [],
              currentTaskId: null,
              taskBlockId: null,
              status: 'ACTIVE',
              currentPhase: 'FOCUS',
              currentCycle: 1,
              plannedCycles: 4,
              runState: 'AUTO_PAUSED',
              pauseReason: null,
              phaseStartedAt: at,
              phasePlannedSeconds: 1500,
              phaseElapsedSeconds: 10,
              runStateChangedAt: new Date().toISOString(),
              timerConfig: {
                focusMinutes: 25,
                shortBreakMinutes: 5,
                longBreakMinutes: 15,
                longBreakInterval: 4,
              },
              monitoringConfig: {
                components: ['FACE'],
                handSource: 'WEBCAM',
                violationGraceSeconds: 1,
                autoPauseOnViolation: true,
                handIdleThresholdSeconds: 15,
                screenHeartbeatSeconds: 60,
                alertTypes: ['OVERLAY', 'SOUND'],
              },
              isMonitored: true,
              calibrationProfileId: null,
              hostConnected: true,
              isHost: true,
              startedAt: at,
              endedAt: null,
              endReason: null,
              liveMetrics: {
                focusSeconds: 10,
                productiveSeconds: 10,
                productivityPercent: 100,
                violationCount: 1,
                breakSeconds: 0,
                pausedSeconds: 0,
                plannedFocusSeconds: 1500,
                perTask: [],
              },
              serverTime: new Date().toISOString(),
            },
          });
        }
        if (url === '/focus-sessions/' + id + '/session-tasks')
          return send({ items: [], total: 0 });
        return route.fulfill({ status: 404 });
      });

      await page.goto('/' + locale + '/focus/session/' + id);

      // Wait for the session timer to render
      await expect(page.getByRole('timer')).toBeVisible({ timeout: 10_000 });

      // The monitoring pipeline starts (host + camera-enabled + ACTIVE).
      // The fake Worker sends face-absent signals on each frame pump tick.
      // After violationGraceSeconds (1s) the ViolationEngine fires VIOLATION_STARTED
      // then ALERT with overlay type, which renders the ViolationOverlay.
      const overlay = page.getByRole('alertdialog');
      await expect(overlay).toBeVisible({ timeout: 15_000 });

      // Verify overlay content in the correct locale
      await expect(overlay.getByText(m.monitoring.overlay.title)).toBeVisible();
      await expect(
        overlay.getByText(m.monitoring.overlay.source.FACE_ABSENT),
      ).toBeVisible();

      // The "I'm back" button is present
      const imBack = overlay.getByRole('button', {
        name: m.monitoring.overlay.imBack,
      });
      await expect(imBack).toBeVisible();

      // Click "I'm back" to dismiss the overlay
      await imBack.click();
      await expect(overlay).not.toBeVisible({ timeout: 5_000 });

      // Distraction reporter should have posted at least one start event
      expect(distractionPosts.length).toBeGreaterThanOrEqual(1);

      // Auto-pause should have been requested (autoPauseOnViolation: true)
      expect(autoPausePosts.length).toBeGreaterThanOrEqual(1);

      // Status chips should show FACE status
      const statusArea = page.getByRole('status', { name: 'Monitoring status' });
      await expect(statusArea).toBeVisible({ timeout: 5_000 });
      await expect(statusArea.getByText(m.monitoring.status.FACE)).toBeVisible();

      // PRV compliance: no third-party requests
      expect(external).toEqual([]);
    },
  );
}
