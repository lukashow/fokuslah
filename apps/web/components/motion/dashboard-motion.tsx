'use client';

/**
 * Dashboard motion primitives (CR-UI, user-directed extension of ADR 0028's
 * motion layer beyond the marketing surface).
 *
 * Strictly utilitarian profile:
 * - duration 0.22s, ease [0.22, 1, 0.36, 1] — no springs, no scale, no blur
 * - micro-displacement only: y 6 -> 0 plus opacity
 * - semantic grouping: at most 3 top-level zones stagger at 0.04s
 * - `useReducedMotion()`: no y offset, 0.1s opacity-only fade
 * - compositor properties only (transform/opacity)
 */

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';

const EASE = [0.22, 1, 0.36, 1] as const;

/** Utilitarian entrance transition: 0.22s, micro-displacement, reduced-motion aware. */
function enter(animating: boolean) {
  if (!animating) return { duration: 0.1 };
  return { duration: 0.22, ease: EASE };
}

function hidden(animating: boolean) {
  return animating ? { opacity: 0, y: 6 } : { opacity: 0 };
}

/**
 * One dashboard structural zone (max 3 per dashboard): header/controls,
 * top KPI row, main content grid. Reveals when `when` becomes true with
 * the shared micro-displacement profile; the parent `DashboardZones`
 * staggers the zones themselves.
 */
export const Zone = ({
  children,
  className,
  when = true,
}: {
  children: ReactNode;
  className?: string;
  /** Reveal only once this is true (typically a query success). */
  when?: boolean;
}) => {
  const reduced = useReducedMotion();
  const animating = !reduced;
  return (
    <motion.div
      className={className}
      initial={hidden(animating)}
      animate={when ? { opacity: 1, y: 0 } : hidden(animating)}
      transition={enter(animating)}
    >
      {children}
    </motion.div>
  );
};

/**
 * Coordinated reveal of the dashboard's structural zones: 3 groups max,
 * `staggerChildren: 0.04`, `delayChildren: 0`. Remains fully hidden until
 * `when` is true so the skeleton underneath shows through.
 */
export const DashboardZones = ({
  children,
  className,
  when = true,
}: {
  children: ReactNode;
  className?: string;
  when?: boolean;
}) => {
  const reduced = useReducedMotion();
  const animating = !reduced;
  return (
    <motion.div
      className={className}
      initial={hidden(animating)}
      animate={when ? 'visible' : 'hidden'}
      variants={{
        hidden: hidden(animating),
        visible: {
          opacity: 1,
          y: 0,
          transition: {
            staggerChildren: 0.04,
            delayChildren: 0,
            ...(animating ? { duration: 0.22, ease: EASE } : { duration: 0.1 }),
          },
        },
      }}
    >
      {children}
    </motion.div>
  );
};

/**
 * Skeleton handoff: fades the loading skeleton out in 0.12s before the
 * dashboard zones reveal. `initial={false}` so no animation runs on the
 * very first mount with content already present.
 */
export const SkeletonHandoff = ({
  loading,
  skeleton,
  children,
}: {
  loading: boolean;
  skeleton: ReactNode;
  children: ReactNode;
}) => (
  <AnimatePresence mode="wait" initial={false}>
    {loading ? (
      <motion.div
        key="skeleton"
        initial={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.12 }}
      >
        {skeleton}
      </motion.div>
    ) : (
      <motion.div key="content" initial={false} animate={{ opacity: 1 }}>
        {children}
      </motion.div>
    )}
  </AnimatePresence>
);
