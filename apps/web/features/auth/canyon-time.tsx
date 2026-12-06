'use client';

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

/**
 * Shared time-of-day for the auth canyon easter egg. The provider follows the
 * device clock until the light/dark toggle is dragged, which pins a manual hour.
 */
type CanyonTimeValue = {
  timeOfDay: number;
  setTimeOfDay: (hour: number) => void;
};

const CanyonTimeContext = createContext<CanyonTimeValue | null>(null);

/** A full 24-hour sweep over ~384px of horizontal drag. */
export const HOURS_PER_DRAG_PIXEL = 24 / 384;

export function hourAfterDrag(baseHour: number, deltaX: number): number {
  return (((baseHour + deltaX * HOURS_PER_DRAG_PIXEL) % 24) + 24) % 24;
}

export function CanyonTimeProvider({ children }: { children: ReactNode }) {
  const [systemHour, setSystemHour] = useState<number | null>(null);
  const [manualHour, setManualHour] = useState<number | null>(null);

  useEffect(() => {
    const syncClock = () => {
      const now = new Date();
      setSystemHour(now.getHours() + now.getMinutes() / 60);
    };
    syncClock();
    const timer = setInterval(syncClock, 30_000);
    return () => clearInterval(timer);
  }, []);

  const value = useMemo<CanyonTimeValue>(
    () => ({
      timeOfDay: manualHour ?? systemHour ?? 18.5,
      setTimeOfDay: (hour) => setManualHour(((hour % 24) + 24) % 24),
    }),
    [manualHour, systemHour],
  );

  return <CanyonTimeContext.Provider value={value}>{children}</CanyonTimeContext.Provider>;
}

export function useCanyonTime(): CanyonTimeValue {
  const value = useContext(CanyonTimeContext);
  if (!value) throw new Error('useCanyonTime must be used inside CanyonTimeProvider');
  return value;
}
