import { SCREEN_HEARTBEAT_SECONDS } from '@fokuslah/shared';
import type { ChangeDetector } from './types';

type Capture = (signal: AbortSignal) => Promise<Blob | undefined>;
const workerPath = '/models/screen-siglip-v1/worker.js';
export function createSiglipDetector(
  capture: Capture,
  open = () => new Worker(workerPath, { type: 'module' }),
): ChangeDetector {
  return createSamplingDetector(capture, open);
}

/** Shared single-flight sampler. Only scheduling status escapes the worker. */
export function createSamplingDetector(capture: Capture, open: () => Worker): ChangeDetector {
  return {
    watch(scope, notify) {
      if (scope.aborted) return;
      const worker = open(),
        life = new AbortController();
      let timer: ReturnType<typeof setTimeout>, deadline: ReturnType<typeof setTimeout>;
      let phase: 'loading' | 'idle' | 'sampling' | 'inferring' = 'loading';
      const stop = () => {
        if (life.signal.aborted) return;
        life.abort();
        clearTimeout(timer);
        clearTimeout(deadline);
        scope.removeEventListener('abort', stop);
        worker.onmessage = null;
        worker.onerror = null;
        worker.onmessageerror = null;
        worker.terminate();
      };
      const fail = () => {
        if (!life.signal.aborted) {
          stop();
          notify('UNAVAILABLE');
        }
      };
      const arm = () => {
        clearTimeout(deadline);
        deadline = setTimeout(fail, SCREEN_HEARTBEAT_SECONDS * 1000);
      };
      const schedule = (delay: number) => {
        phase = 'idle';
        timer = setTimeout(async () => {
          if (life.signal.aborted) return;
          phase = 'sampling';
          arm();
          try {
            const frame = await capture(life.signal);
            if (life.signal.aborted) return;
            if (!frame) {
              clearTimeout(deadline);
              schedule(2000);
              return;
            }
            phase = 'inferring';
            worker.postMessage(frame);
          } catch {
            fail();
          }
        }, delay);
      };
      scope.addEventListener('abort', stop, { once: true });
      worker.onmessage = ({ data }: MessageEvent<unknown>) => {
        if (life.signal.aborted) return;
        clearTimeout(deadline);
        if (phase === 'loading' && data === 'LOADED') schedule(0);
        else if (phase === 'inferring' && (data === 'READY' || data === 'CHANGE')) {
          notify('READY');
          if (data === 'CHANGE' && !life.signal.aborted) notify('CHANGE');
          if (!life.signal.aborted) schedule(2000);
        } else fail();
      };
      worker.onerror = worker.onmessageerror = fail;
      try {
        arm();
        worker.postMessage('INIT');
      } catch {
        fail();
      }
    },
  };
}
