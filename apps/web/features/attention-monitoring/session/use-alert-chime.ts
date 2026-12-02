'use client';

import { useCallback, useRef } from 'react';

/**
 * Synthesises a short two-tone chime via Web Audio API.
 * No external file needed — satisfies PRV-01…09 (no third-party requests).
 */
export function useAlertChime() {
  const ctxRef = useRef<AudioContext | null>(null);

  const play = useCallback(() => {
    try {
      if (!ctxRef.current) ctxRef.current = new AudioContext();
      const ctx = ctxRef.current;
      const now = ctx.currentTime;

      const playTone = (freq: number, start: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.3, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
        osc.connect(gain).connect(ctx.destination);
        osc.start(start);
        osc.stop(start + duration);
      };

      playTone(880, now, 0.15);
      playTone(1174.66, now + 0.15, 0.2);
    } catch {
      // Audio not available (e.g. autoplay blocked) — silent fallback
    }
  }, []);

  return play;
}
