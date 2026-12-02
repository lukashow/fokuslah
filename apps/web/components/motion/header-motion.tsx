'use client';

/**
 * Landing header motion (ADR 0028): a one-shot fade-and-drop of the
 * header on page load — short, subtle, and disabled under reduced
 * motion (MotionConfig at the marketing root).
 */

import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

export function HeaderMotion({ children }: { children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
