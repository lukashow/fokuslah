'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { DistractionEvent, FocusSessionState } from '@fokuslah/schemas';

/**
 * First-party focus-session effects. The files are served from the app origin
 * (PRV-09); nothing is fetched from a CDN and no microphone is opened.
 */
export type SessionSoundName = 'tick' | 'start' | 'finishRest' | 'loseFocus';

export const SESSION_SOUND_PATHS: Record<SessionSoundName, string> = {
  tick: '/sounds/tick.webm',
  start: '/sounds/start-section.webm',
  finishRest: '/sounds/finish-session-rest.webm',
  loseFocus: '/sounds/lose-focus-reminder.webm',
};

const DEFAULT_VOLUME_PERCENT = 70;
const START_REPLAY_WINDOW_MS = 30_000;

/** Lazily creates one audio element per effect and reuses it. */
export class SessionSoundPlayer {
  private readonly elements = new Map<SessionSoundName, HTMLAudioElement>();
  private volume = DEFAULT_VOLUME_PERCENT / 100;

  setVolume(percent: number | undefined): void {
    this.volume =
      percent === undefined
        ? DEFAULT_VOLUME_PERCENT / 100
        : Math.min(1, Math.max(0, percent / 100));
    for (const element of this.elements.values()) element.volume = this.volume;
  }

  play(name: SessionSoundName): void {
    if (this.volume <= 0 || typeof Audio === 'undefined') return;
    let element = this.elements.get(name);
    if (!element) {
      element = new Audio(SESSION_SOUND_PATHS[name]);
      element.preload = 'auto';
      element.volume = this.volume;
      this.elements.set(name, element);
    }
    element.currentTime = 0;
    // Autoplay can still be denied on a fresh document; the visual state is
    // independent and the next gesture may unlock later plays.
    try {
      const started = element.play();
      if (started) void started.catch(() => undefined);
    } catch {
      // Older test environments and strict browsers can throw synchronously.
    }
  }

  dispose(): void {
    for (const element of this.elements.values()) {
      try {
        element.pause();
        element.removeAttribute('src');
        element.load();
      } catch {
        // A partially implemented media element must not break unmounting.
      }
    }
    this.elements.clear();
  }
}

/**
 * Plays the focus-session effects from server-shaped session state:
 * - start when a FOCUS phase begins (initial start, or after a break)
 * - one tick per second in the last five seconds of FOCUS
 * - finish when FOCUS hands over to a rest phase
 * - lose-focus for non-screen violations; `playLoseFocus` is also called by
 *   the live screen runtime (which owns the real-time screen alert path)
 */
export function useSessionSounds({
  session,
  distractions,
  remainingSeconds,
  nowMs,
  volume,
  suppressStart = false,
}: {
  session: FocusSessionState | undefined;
  distractions: readonly DistractionEvent[] | undefined;
  remainingSeconds: number;
  nowMs: number;
  volume: number | undefined;
  /** The preparation buffer holds the timer paused; call `playStart` when it ends. */
  suppressStart?: boolean;
}): { playLoseFocus: () => void; playStart: () => void } {
  const player = useMemo(() => new SessionSoundPlayer(), []);
  const phaseKey = useRef<string | null>(null);
  const tickKey = useRef<string | null>(null);
  const seenViolations = useRef<Set<string>>(new Set());
  const violationsReady = useRef(false);

  useEffect(() => {
    player.setVolume(volume);
  }, [player, volume]);

  useEffect(() => () => player.dispose(), [player]);

  useEffect(() => {
    if (!session || session.status !== 'ACTIVE') {
      phaseKey.current = null;
      tickKey.current = null;
      return;
    }
    const key = `${session.currentPhase}:${session.currentCycle}:${session.phaseStartedAt}`;
    const previous = phaseKey.current;
    if (previous === key) return;
    phaseKey.current = key;

    const isFocus = session.currentPhase === 'FOCUS';
    const isRest = session.currentPhase === 'SHORT_BREAK' || session.currentPhase === 'LONG_BREAK';
    if (isFocus) {
      if (session.runState !== 'RUNNING' || suppressStart) return;
      // A phase that started long ago is a resume/observer load, not a fresh start.
      const startedRecently = nowMs - Date.parse(session.phaseStartedAt) < START_REPLAY_WINDOW_MS;
      if (previous !== null || startedRecently) {
        const replayKey = `fokuslah:session-sound:${session.id}:${key}`;
        let alreadyPlayed = false;
        try {
          alreadyPlayed = sessionStorage.getItem(replayKey) === '1';
          sessionStorage.setItem(replayKey, '1');
        } catch {
          // Storage can be unavailable in private modes; play without the guard.
        }
        if (!alreadyPlayed) player.play('start');
      }
    } else if (isRest && previous?.startsWith('FOCUS:')) {
      player.play('finishRest');
    }
  }, [session, nowMs, player, suppressStart]);

  useEffect(() => {
    if (
      !session ||
      session.status !== 'ACTIVE' ||
      session.runState !== 'RUNNING' ||
      session.currentPhase !== 'FOCUS'
    ) {
      tickKey.current = null;
      return;
    }
    if (remainingSeconds > 5 || remainingSeconds <= 0) {
      if (remainingSeconds > 5) tickKey.current = null;
      return;
    }
    const key = `${session.currentCycle}:${session.phaseStartedAt}:${remainingSeconds}`;
    if (tickKey.current === key) return;
    tickKey.current = key;
    player.play('tick');
  }, [
    session?.status,
    session?.runState,
    session?.currentPhase,
    session?.currentCycle,
    session?.phaseStartedAt,
    remainingSeconds,
    player,
  ]);

  // Screen and camera violations play from their live runtimes (including
  // repeats). This watcher covers every other persisted source (hand, pickup,
  // presence) as soon as the session detail receives the new event.
  useEffect(() => {
    if (!session) return;
    const violations = (distractions ?? []).filter((event) => event.kind === 'VIOLATION');
    if (!violationsReady.current) {
      for (const violation of violations) seenViolations.current.add(violation.id);
      violationsReady.current = true;
      return;
    }
    if (session.status !== 'ACTIVE' || !session.isHost) return;
    const sound = session.monitoringConfig.alertTypes.includes('SOUND');
    for (const violation of violations) {
      if (seenViolations.current.has(violation.id)) continue;
      seenViolations.current.add(violation.id);
      if (!sound) continue;
      if (
        violation.source === 'SCREEN_IRRELEVANT' ||
        violation.source === 'DISTRACTING_SITE' ||
        violation.source === 'FACE_ABSENT' ||
        violation.source === 'HEAD_OUT_OF_RANGE' ||
        violation.source === 'GAZE_OUT_OF_RANGE'
      ) {
        continue;
      }
      player.play('loseFocus');
    }
  }, [session, distractions, player]);

  const playStart = useCallback(() => {
    if (!session) return;
    const key = `${session.currentPhase}:${session.currentCycle}:${session.phaseStartedAt}`;
    phaseKey.current = key;
    try {
      sessionStorage.setItem(`fokuslah:session-sound:${session.id}:${key}`, '1');
    } catch {
      // Play without the replay guard when storage is unavailable.
    }
    player.play('start');
  }, [player, session]);

  return {
    playLoseFocus: useCallback(() => player.play('loseFocus'), [player]),
    playStart,
  };
}
