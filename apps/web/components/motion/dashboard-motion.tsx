'use client';

/**
 * Dashboard motion primitives (CR-UI, user-directed extension of ADR 0028's
 * motion layer beyond the marketing surface).
 *
 * Same policy as the landing primitives: transform/opacity only (GPU
 * composited), one-shot entrances well under a second, and no motion for
 * users who prefer reduced motion — `MotionConfig reducedMotion="user"`
 * wraps the dashboard root. Unlike the landing `Reveal`, these fire when
 * data finishes loading (`when`), not on scroll-into-view, because
 * dashboard cards mount immediately and swap skeletons for content.
 */

import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

const EASE = [0.22, 1, 0.36, 1] as const;

/** One-shot fade-and-rise triggered by `when` (typically a query success). */
export const Rise = ({
  children,
  className,
  when = true,
  delay = 0,
  distance = 16,
}: {
  children: ReactNode;
  className?: string;
  /** Fire the entrance only once this is true; stay hidden until then. */
  when?: boolean;
  /** Seconds; used for staggering siblings. */
  delay?: number;
  /** Pixels of upward travel; small = subtle. */
  distance?: number;
}) => (
  <motion.div
    className={className}
    initial={{ opacity: 0, y: distance }}
    animate={when ? { opacity: 1, y: 0 } : { opacity: 0, y: distance }}
    transition={{ duration: 0.5, ease: EASE, delay }}
  >
    {children}
  </motion.div>
);

/** Stagger helper: the delay for sibling `n` of a list. */
export const staggerDelay = (index: number, gap = 0.06): number => index * gap;
