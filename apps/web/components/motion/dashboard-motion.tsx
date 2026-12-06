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

/**
 * One structural zone of a screen (max 3 per screen): header/controls,
 * top KPI row, main content. Variant-driven so the parent
 * {@link DashboardZones} orchestrates the 0.04s stagger.
 */
export const Zone = ({ children, className }: { children: ReactNode; className?: string }) => {
  const reduced = useReducedMotion();
  return (
    <motion.div
      className={className}
      variants={{
        hidden: reduced ? { opacity: 0 } : { opacity: 0, y: 6 },
        visible: {
          opacity: 1,
          y: 0,
          transition: reduced ? { duration: 0.1 } : { duration: 0.22, ease: EASE },
        },
      }}
    >
      {children}
    </motion.div>
  );
};

/**
 * Coordinated reveal of a screen's structural zones: 3 groups max,
 * `staggerChildren: 0.04`, `delayChildren: 0`. Remains in the `hidden`
 * variant (children invisible) until `when` is true so the skeleton
 * underneath shows through.
 */
export const DashboardZones = ({
  children,
  className,
  when = true,
}: {
  children: ReactNode;
  className?: string;
  /** Reveal the zones only once this is true (typically a query success). */
  when?: boolean;
}) => (
  <motion.div
    className={className}
    initial="hidden"
    animate={when ? 'visible' : 'hidden'}
    variants={{
      hidden: {},
      visible: { transition: { staggerChildren: 0.04, delayChildren: 0 } },
    }}
  >
    {children}
  </motion.div>
);

/**
 * Skeleton handoff: fades the loading skeleton out in 0.12s before the
 * zones reveal. `initial={false}` so no animation runs on the very first
 * mount with content already present.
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

/**
 * Open/close transition for modal overlays rendered from React state
 * (role="dialog" divs, drawer cards). Same utilitarian profile as the
 * zones: 220ms, micro-displacement, opacity-only under reduced motion.
 * The scrim fades in/out over 120ms. Wrap the conditional render in
 * {@link AnimatePresence} at the call site so the exit runs.
 */
export const ModalOverlay = ({
  children,
  className,
  ...aria
}: {
  children: ReactNode;
  className?: string;
  role?: 'dialog' | 'alertdialog';
  'aria-modal'?: 'true';
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  'data-testid'?: string;
}) => {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.12 }}
      {...aria}
    >
      {children}
    </motion.div>
  );
};

/** The dialog panel inside a {@link ModalOverlay}. */
export const ModalPanel = ({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) => {
  const reduced = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
      animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
      transition={reduced ? { duration: 0.1 } : { duration: 0.22, ease: EASE }}
    >
      {children}
    </motion.div>
  );
};
