'use client';

/**
 * Landing motion primitives (ADR 0028).
 *
 * Every animation is transform/opacity only (GPU-composited, 60fps),
 * fires once on scroll-into-view, finishes in well under a second,
 * and degrades to no motion when the user prefers reduced motion —
 * `MotionConfig reducedMotion="user"` is set on the marketing root.
 */

import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

const EASE = [0.22, 1, 0.36, 1] as const;

/** One-shot fade-and-rise when the element scrolls into view. */
export const Reveal = ({
  children,
  className,
  delay = 0,
  distance = 24,
}: {
  children: ReactNode;
  className?: string;
  /** Seconds; keep the total section entrance under ~600ms. */
  delay?: number;
  /** Pixels of upward travel; small = subtle, expensive-feeling. */
  distance?: number;
}) => (
  <motion.div
    className={className}
    initial={{ opacity: 0, y: distance }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, margin: '-80px' }}
    transition={{ duration: 0.6, ease: EASE, delay }}
  >
    {children}
  </motion.div>
);

/** Staggered container: coordinates its {@link StaggerItem} children. */
export const Stagger = ({
  children,
  className,
  gap = 0.08,
}: {
  children: ReactNode;
  className?: string;
  /** Seconds between children. */
  gap?: number;
}) => (
  <motion.div
    className={className}
    initial="hidden"
    whileInView="visible"
    viewport={{ once: true, margin: '-80px' }}
    variants={{
      hidden: {},
      visible: { transition: { staggerChildren: gap } },
    }}
  >
    {children}
  </motion.div>
);

/** A child of {@link Stagger}: fades in when the container does. */
export const StaggerItem = ({
  children,
  className,
  distance = 28,
}: {
  children: ReactNode;
  className?: string;
  distance?: number;
}) => (
  <motion.div
    className={className}
    variants={{
      hidden: { opacity: 0, y: distance },
      visible: { opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE } },
    }}
  >
    {children}
  </motion.div>
);

/**
 * Slow ambient floating loop for background atmosphere: a few
 * translated pixels over many seconds, alternating direction.
 * Long duration keeps it calm; transform-only keeps it cheap.
 */
export const FloatingElement = ({
  children,
  className,
  duration = 16,
  distance = 18,
}: {
  children: ReactNode;
  className?: string;
  /** Seconds for one full half-cycle (up or down). */
  duration?: number;
  /** Pixels of travel. */
  distance?: number;
}) => (
  <motion.div
    className={className}
    aria-hidden="true"
    initial={{ y: 0 }}
    animate={{ y: [-distance / 2, distance / 2] }}
    transition={{ duration, repeat: Infinity, repeatType: 'mirror', ease: 'easeInOut', delay: 0 }}
  >
    {children}
  </motion.div>
);
