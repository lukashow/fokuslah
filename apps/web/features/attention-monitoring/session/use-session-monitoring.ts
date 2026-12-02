'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { CameraCalibration, EngineOutput, MonitoringConfig, SignalFrame } from '../engine/types';
import { ViolationEngine } from '../engine/violation-engine';
import { MonitoringController, type MonitoringControllerConfig } from '../worker/monitoring-controller';

export type SessionMonitoringConfig = {
  monitoringConfig: MonitoringConfig;
  calibration: CameraCalibration | null;
  onOutput: (outputs: EngineOutput[]) => void;
  onFpsUpdate?: (fps: number) => void;
  onStatusChange?: (status: 'ready' | 'error' | 'stopped', detail?: string) => void;
};

export function useSessionMonitoring(config: SessionMonitoringConfig) {
  const engineRef = useRef<ViolationEngine | null>(null);
  const controllerRef = useRef<MonitoringController | null>(null);
  const configRef = useRef(config);
  configRef.current = config;

  const handleSignal = useCallback((frame: SignalFrame) => {
    const engine = engineRef.current;
    if (!engine) return;
    const outputs = engine.pushSignal(frame);
    if (outputs.length > 0) configRef.current.onOutput(outputs);
    configRef.current.onFpsUpdate?.(frame.fps);
  }, []);

  const start = useCallback(async () => {
    const engine = new ViolationEngine({
      now: () => performance.now() + performance.timeOrigin,
      nextId: () => crypto.randomUUID(),
    });
    engine.configure(configRef.current.monitoringConfig, configRef.current.calibration);
    engineRef.current = engine;

    const controllerConfig: MonitoringControllerConfig = {
      wasmPath: '/models/wasm/',
      modelPath: '/models/face_landmarker.task',
      delegate: 'GPU',
      onSignal: handleSignal,
      onStatus: (status, detail) => {
        configRef.current.onStatusChange?.(status, detail);
      },
    };

    const controller = new MonitoringController(controllerConfig);
    controllerRef.current = controller;
    await controller.acquireCamera();
    await controller.start();
  }, [handleSignal]);

  const setFocusActive = useCallback((active: boolean) => {
    const engine = engineRef.current;
    if (!engine) return;
    const outputs = engine.setFocusActive(active);
    if (outputs.length > 0) configRef.current.onOutput(outputs);
  }, []);

  const stop = useCallback(() => {
    controllerRef.current?.stop();
    controllerRef.current = null;
    engineRef.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  return {
    start,
    stop,
    setFocusActive,
    get videoElement() {
      return controllerRef.current?.videoElement ?? null;
    },
    get mediaStream() {
      return controllerRef.current?.mediaStream ?? null;
    },
  };
}
