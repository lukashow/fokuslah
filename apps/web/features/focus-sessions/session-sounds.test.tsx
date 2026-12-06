// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import type { DistractionEvent, FocusSessionState } from '@fokuslah/schemas';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionSoundPlayer, useSessionSounds } from './session-sounds';

class FakeAudio {
  src: string;
  volume = 1;
  currentTime = 0;
  preload = '';
  play = vi.fn(() => Promise.resolve());
  pause = vi.fn();
  load = vi.fn();
  removeAttribute = vi.fn();

  constructor(src: string) {
    this.src = src;
    audios.push(this);
  }
}

let audios: FakeAudio[] = [];

beforeEach(() => {
  audios = [];
  vi.stubGlobal('Audio', FakeAudio);
  sessionStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const NOW = Date.parse('2026-12-06T10:00:00.000Z');

function session(overrides: Partial<FocusSessionState> = {}): FocusSessionState {
  return {
    id: 'session-1',
    status: 'ACTIVE',
    isHost: true,
    currentPhase: 'FOCUS',
    currentCycle: 1,
    phaseStartedAt: new Date(NOW).toISOString(),
    runState: 'RUNNING',
    monitoringConfig: { alertTypes: ['SOUND'] },
    ...overrides,
  } as unknown as FocusSessionState;
}

function violation(id: string, source: DistractionEvent['source']): DistractionEvent {
  return {
    id,
    kind: 'VIOLATION',
    source,
    startedAt: new Date(NOW).toISOString(),
    endedAt: null,
  } as unknown as DistractionEvent;
}

function plays(path: string) {
  return audios
    .filter((audio) => audio.src === `/sounds/${path}`)
    .reduce((total, audio) => total + audio.play.mock.calls.length, 0);
}

describe('SessionSoundPlayer', () => {
  it('reuses one element per effect and applies the user volume', () => {
    const player = new SessionSoundPlayer();
    player.setVolume(50);
    player.play('tick');
    player.play('tick');

    expect(audios).toHaveLength(1);
    expect(audios[0]?.src).toBe('/sounds/tick.webm');
    expect(audios[0]?.volume).toBe(0.5);
    expect(audios[0]?.play).toHaveBeenCalledTimes(2);
  });

  it('does not create media at zero volume', () => {
    const player = new SessionSoundPlayer();
    player.setVolume(0);
    player.play('loseFocus');
    expect(audios).toHaveLength(0);
  });
});

describe('useSessionSounds', () => {
  it('plays start, five ticks, and finish across a focus phase', () => {
    const initial = {
      session: session(),
      distractions: [] as DistractionEvent[],
      remainingSeconds: 1500,
      nowMs: NOW,
      volume: 100,
    };
    const { rerender } = renderHook((props: typeof initial) => useSessionSounds(props), {
      initialProps: initial,
    });

    expect(plays('start-section.webm')).toBe(1);

    for (const remaining of [5, 4, 3, 2, 1]) {
      rerender({ ...initial, remainingSeconds: remaining });
    }
    expect(plays('tick.webm')).toBe(5);

    // Re-rendering the same second must not replay the tick.
    rerender({ ...initial, remainingSeconds: 1 });
    expect(plays('tick.webm')).toBe(5);

    const rest = session({
      currentPhase: 'SHORT_BREAK',
      phaseStartedAt: new Date(NOW + 60_000).toISOString(),
    });
    rerender({ ...initial, session: rest, remainingSeconds: 300 });
    expect(plays('finish-session-rest.webm')).toBe(1);
  });

  it('plays the lose-focus reminder for a new non-screen violation only', () => {
    const initial = {
      session: session(),
      distractions: [violation('old', 'FACE_ABSENT')],
      remainingSeconds: 1000,
      nowMs: NOW,
      volume: 100,
    };
    const { rerender, result } = renderHook((props: typeof initial) => useSessionSounds(props), {
      initialProps: initial,
    });

    // A violation that predates the hook load is not replayed.
    expect(plays('lose-focus-reminder.webm')).toBe(0);

    rerender({
      ...initial,
      distractions: [...initial.distractions, violation('face', 'FACE_ABSENT')],
    });
    expect(plays('lose-focus-reminder.webm')).toBe(1);

    // Screen checks have their own real-time alert path.
    rerender({
      ...initial,
      distractions: [
        ...initial.distractions,
        violation('face', 'FACE_ABSENT'),
        violation('screen', 'SCREEN_IRRELEVANT'),
      ],
    });
    expect(plays('lose-focus-reminder.webm')).toBe(1);

    act(() => result.current.playLoseFocus());
    expect(plays('lose-focus-reminder.webm')).toBe(2);
  });
});
