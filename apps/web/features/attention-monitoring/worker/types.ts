import type { SignalFrame } from '../engine/types';

export type WorkerInMessage =
  | { type: 'init'; wasmPath: string; modelPath: string; delegate: 'GPU' | 'CPU' }
  | { type: 'process'; frame: VideoFrame | ImageBitmap; t: number }
  | { type: 'stop' };

export type WorkerOutMessage =
  | { type: 'ready'; delegate: 'GPU' | 'CPU' }
  | { type: 'signal'; frame: SignalFrame }
  | { type: 'error'; message: string }
  | { type: 'stopped' };
