import { MONITORING_TARGET_FPS } from '@fokuslah/shared';
import type { CameraCalibration, SignalFrame } from '../engine/types';
import type { WorkerInMessage, WorkerOutMessage } from './types';

export type MonitoringControllerConfig = {
  wasmPath: string;
  modelPath: string;
  delegate: 'GPU' | 'CPU';
  onSignal: (frame: SignalFrame) => void;
  onStatus: (status: 'ready' | 'error' | 'stopped', detail?: string) => void;
};

export class MonitoringController {
  private worker: Worker | null = null;
  private stream: MediaStream | null = null;
  private tickId: ReturnType<typeof setInterval> | null = null;
  private video: HTMLVideoElement | null = null;
  private running = false;

  constructor(private readonly config: MonitoringControllerConfig) {}

  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;

    this.worker = new Worker(
      new URL('./monitoring.worker.ts', import.meta.url),
      { type: 'classic', name: 'monitoring' },
    );

    this.worker.onmessage = (e: MessageEvent<WorkerOutMessage>) => {
      const msg = e.data;
      switch (msg.type) {
        case 'ready':
          this.config.onStatus('ready', msg.delegate);
          this.startFramePump();
          break;
        case 'signal':
          this.config.onSignal(msg.frame);
          break;
        case 'error':
          this.config.onStatus('error', msg.message);
          break;
        case 'stopped':
          this.config.onStatus('stopped');
          break;
      }
    };

    const initMsg: WorkerInMessage = {
      type: 'init',
      wasmPath: this.config.wasmPath,
      modelPath: this.config.modelPath,
      delegate: this.config.delegate,
    };
    this.worker.postMessage(initMsg);
  }

  async acquireCamera(constraints?: MediaTrackConstraints): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: constraints ?? { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
      audio: false,
    });

    this.video = document.createElement('video');
    this.video.srcObject = this.stream;
    this.video.muted = true;
    this.video.playsInline = true;
    await this.video.play();
  }

  private startFramePump(): void {
    const interval = Math.round(1000 / MONITORING_TARGET_FPS);
    this.tickId = setInterval(() => {
      if (!this.worker || !this.video || !this.running) return;
      if (this.video.readyState < 2) return;

      try {
        const bitmap = (this.video as any).captureFrame?.() as ImageBitmap | undefined;
        if (bitmap) {
          const msg: WorkerInMessage = { type: 'process', frame: bitmap, t: performance.now() + performance.timeOrigin };
          this.worker.postMessage(msg, [bitmap]);
        } else {
          createImageBitmap(this.video).then((bmp) => {
            if (!this.worker || !this.running) { bmp.close(); return; }
            const msg: WorkerInMessage = { type: 'process', frame: bmp, t: performance.now() + performance.timeOrigin };
            this.worker.postMessage(msg, [bmp]);
          }).catch(() => {});
        }
      } catch {
        // skip frame
      }
    }, interval);
  }

  stop(): void {
    this.running = false;

    if (this.tickId !== null) {
      clearInterval(this.tickId);
      this.tickId = null;
    }

    if (this.worker) {
      this.worker.postMessage({ type: 'stop' } satisfies WorkerInMessage);
      setTimeout(() => {
        this.worker?.terminate();
        this.worker = null;
      }, 1000);
    }

    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }

    if (this.video) {
      this.video.srcObject = null;
      this.video = null;
    }
  }

  get videoElement(): HTMLVideoElement | null {
    return this.video;
  }

  get mediaStream(): MediaStream | null {
    return this.stream;
  }
}
