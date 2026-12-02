'use client';

/**
 * Marketing-root motion configuration (ADR 0028): centralizes the
 * reduced-motion policy so every landing animation degrades
 * gracefully when the OS prefers-reduced-motion setting is on.
 */

import { MotionConfig } from 'framer-motion';
import type { ReactNode } from 'react';

export function MarketingMotionRoot({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
