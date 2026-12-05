'use client';

/**
 * Dashboard-root motion configuration: centralizes the reduced-motion
 * policy so dashboard entrance animations degrade to no motion when the
 * OS prefers-reduced-motion setting is on (same as ADR 0028's root).
 */

import { MotionConfig } from 'framer-motion';
import type { ReactNode } from 'react';

export function DashboardMotionRoot({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
