'use client';
/* eslint-disable i18next/no-literal-string -- SPIKE M3-01 harness, never merged */
import { useEffect, useRef, useState } from 'react';

type Strategy = 'processor' | 'worker-tick' | 'raf' | 'pip-raf';
type Sample = { t: number; ms: number; face: boolean; visibility: string; focus: boolean };
type Segment = { label: string; start: number; end?: number };

const TARGET_FPS = 10;

declare global {
  interface Window {
    __spike?: {
      start: (strategy: Strategy, delegate?: 'GPU' | 'CPU') => Promise<string>;
      mark: (label: string) => void;
      summary: () => unknown;
      openPip: () => Promise<boolean>;
      status: () => { ready: boolean; error?: string; delegate?: string; frames: number };
    };
    documentPictureInPicture?: { requestWindow(options?: { width: number; height: number }): Promise<Window> };
  }
}

export function SpikeHarness() {
  const video = useRef<HTMLVideoElement>(null);
  const worker = useRef<Worker | undefined>(undefined);
  const samples = useRef<Sample[]>([]);
  const dropped = useRef(0);
  const segments = useRef<Segment[]>([]);
  const meta = useRef<{ ready: boolean; error?: string; delegate?: string; initMs?: number; strategy?: Strategy }>({
    ready: false,
  });
  const pipWindow = useRef<Window | undefined>(undefined);
  const [live, setLive] = useState('idle');
  const [label, setLabel] = useState('visible');
  const lastSent = useRef(0);

  useEffect(() => {
    function summary() {
      const now = performance.now();
      const segs = segments.current.map((s, i) => {
        const end = s.end ?? segments.current[i + 1]?.start ?? now;
        const inSeg = samples.current.filter((x) => x.t >= s.start && x.t < end);
        let maxGap = 0;
        let prev = s.start;
        for (const x of inSeg) {
          maxGap = Math.max(maxGap, x.t - prev);
          prev = x.t;
        }
        maxGap = Math.max(maxGap, end - prev);
        const seconds = (end - s.start) / 1000;
        return {
          label: s.label,
          seconds: Math.round(seconds * 10) / 10,
          frames: inSeg.length,
          fps: Math.round((inSeg.length / seconds) * 100) / 100,
          avgInferenceMs: inSeg.length
            ? Math.round(inSeg.reduce((a, x) => a + x.ms, 0) / inSeg.length)
            : null,
          maxGapMs: Math.round(maxGap),
          watchdogWouldFire: maxGap > 10_000,
          faceShare: inSeg.length ? Math.round((inSeg.filter((x) => x.face).length / inSeg.length) * 100) / 100 : null,
          visibility: [...new Set(inSeg.map((x) => x.visibility))],
          focused: [...new Set(inSeg.map((x) => x.focus))],
        };
      });
      return {
        userAgent: navigator.userAgent,
        strategy: meta.current.strategy,
        delegate: meta.current.delegate,
        initMs: meta.current.initMs,
        error: meta.current.error,
        droppedFrames: dropped.current,
        segments: segs,
      };
    }

    function record(t: number, ms: number, face: boolean) {
      samples.current.push({
        t,
        ms,
        face,
        visibility: document.visibilityState,
        focus: document.hasFocus(),
      });
      if (samples.current.length % 5 === 0) {
        const recent = samples.current.filter((x) => x.t > t - 5000);
        const faces = recent.filter((x) => x.face).length;
        setLive(
          `${(recent.length / 5).toFixed(1)} fps (last 5 s) · face in ${faces}/${recent.length} frames · ${samples.current.length} total`,
        );
      }
    }

    function send(frame: ImageBitmap | VideoFrame) {
      worker.current?.postMessage({ type: 'frame', frame, t: performance.now() }, [frame]);
    }

    async function grabFromVideo() {
      const el = video.current;
      if (!el || el.readyState < 2) return;
      send(await createImageBitmap(el));
    }

    async function start(strategy: Strategy, delegate: 'GPU' | 'CPU' = 'GPU'): Promise<string> {
      meta.current.strategy = strategy;
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, frameRate: 30 },
        audio: false,
      });
      const el = video.current!;
      el.srcObject = stream;
      await el.play();
      const w = new Worker('/models/monitoring.worker.js');
      worker.current = w;
      const ready = new Promise<string>((resolve) => {
        w.onmessage = (event: MessageEvent) => {
          const m = event.data as Record<string, unknown> & { type: string };
          if (m.type === 'ready') {
            meta.current = { ...meta.current, ready: true, delegate: String(m.delegate), initMs: Number(m.ms) };
            resolve('ready');
          } else if (m.type === 'init-error') {
            meta.current.error = `${String(m.stage)}: ${String(m.message)}`;
            resolve('error');
          } else if (m.type === 'result') record(Number(m.t), Number(m.ms), Boolean(m.face));
          else if (m.type === 'dropped') dropped.current++;
          else if (m.type === 'grab') void grabFromVideo();
        };
        w.onerror = (event) => {
          meta.current.error = `worker: ${event.message}`;
          resolve('error');
        };
      });
      w.postMessage({ type: 'init', origin: location.origin, delegate });
      const state = await ready;
      if (state !== 'ready') return meta.current.error ?? 'error';
      segments.current = [{ label, start: performance.now() }];

      if (strategy === 'processor') {
        const Processor = (globalThis as { MediaStreamTrackProcessor?: new (init: { track: MediaStreamTrack }) => { readable: ReadableStream<VideoFrame> } }).MediaStreamTrackProcessor;
        if (!Processor) return 'MediaStreamTrackProcessor unavailable';
        const reader = new Processor({ track: stream.getVideoTracks()[0]! }).readable.getReader();
        void (async () => {
          for (;;) {
            const { value, done } = await reader.read();
            if (done || !value) return;
            const now = performance.now();
            if (now - lastSent.current >= 1000 / TARGET_FPS - 15) {
              lastSent.current = now;
              send(value);
            } else value.close();
          }
        })();
      } else if (strategy === 'worker-tick') {
        w.postMessage({ type: 'tick', fps: TARGET_FPS });
      } else {
        const loop = () => {
          const host = strategy === 'pip-raf' && pipWindow.current ? pipWindow.current : window;
          const now = performance.now();
          if (now - lastSent.current >= 1000 / TARGET_FPS - 15) {
            lastSent.current = now;
            void grabFromVideo();
          }
          host.requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      }
      setLive(`running ${strategy} (${meta.current.delegate})`);
      return 'running';
    }

    function mark(next: string) {
      const now = performance.now();
      const current = segments.current.at(-1);
      if (current && current.end === undefined) current.end = now;
      segments.current.push({ label: next, start: now });
    }

    async function openPip(): Promise<boolean> {
      if (!window.documentPictureInPicture) return false;
      const pip = await window.documentPictureInPicture.requestWindow({ width: 240, height: 120 });
      pip.document.body.textContent = 'Fokuslah spike: monitoring';
      pipWindow.current = pip;
      return true;
    }

    window.__spike = {
      start,
      mark,
      summary,
      openPip,
      status: () => ({
        ready: meta.current.ready,
        error: meta.current.error,
        delegate: meta.current.delegate,
        frames: samples.current.length,
      }),
    };
  }, [label]);

  return (
    <main style={{ padding: 24, fontFamily: 'sans-serif', display: 'grid', gap: 12, maxWidth: 640 }}>
      <h1>M3-01 hidden-tab spike</h1>
      <ol style={{ lineHeight: 1.6 }}>
        <li>Click a Start button (Chrome/Edge: track processor; Firefox: worker tick). Allow the camera; sit in view.</li>
        <li>Stay on this tab 30 s. Then, for each state: pick it in “Next state”, click Mark, do it for 30 s, come back.</li>
        <li>hidden-tab: switch to another tab · minimized: minimize the window · other-app: click another app so it covers this window · pip (Chrome/Edge): click “Open mini window”, then switch tab.</li>
        <li>Finally pick visible, Mark, wait 5 s, click “Copy results” and paste the text into the chat.</li>
      </ol>
      <video ref={video} muted playsInline width={320} height={240} />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" onClick={() => void window.__spike?.start('processor')}>
          Start: track processor
        </button>
        <button type="button" onClick={() => void window.__spike?.start('worker-tick')}>
          Start: worker tick
        </button>
        <button type="button" onClick={() => void window.__spike?.start('raf')}>
          Start: main-thread rAF
        </button>
        <button type="button" onClick={() => void window.__spike?.openPip()}>
          Open mini window
        </button>
      </div>
      <label>
        Next state{' '}
        <select value={label} onChange={(e) => setLabel(e.target.value)}>
          <option value="visible">visible</option>
          <option value="hidden-tab">hidden-tab</option>
          <option value="minimized">minimized</option>
          <option value="other-app">other-app</option>
          <option value="pip">pip</option>
        </select>{' '}
        <button type="button" onClick={() => window.__spike?.mark(label)}>
          Mark
        </button>
      </label>
      <button
        type="button"
        onClick={() => void navigator.clipboard.writeText(JSON.stringify(window.__spike?.summary(), null, 2))}
      >
        Copy results
      </button>
      <output aria-live="polite">{live}</output>
    </main>
  );
}
