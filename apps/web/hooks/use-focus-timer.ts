import { create } from 'zustand';

interface FocusTimerState {
  secondsRemaining: number;
  isRunning: boolean;
  activeSessionId: string | null;
  startTimer: (durationInSeconds: number, sessionId: string) => void;
  pauseTimer: () => void;
  resetTimer: () => void;
  tick: () => void;
}

export const useFocusTimerStore = create<FocusTimerState>((set) => ({
  secondsRemaining: 25 * 60,
  isRunning: false,
  activeSessionId: null,
  startTimer: (duration, sessionId) =>
    set({ secondsRemaining: duration, isRunning: true, activeSessionId: sessionId }),
  pauseTimer: () => set({ isRunning: false }),
  resetTimer: () => set({ secondsRemaining: 25 * 60, isRunning: false, activeSessionId: null }),
  tick: () => set((state) => ({ secondsRemaining: Math.max(0, state.secondsRemaining - 1) })),
}));
