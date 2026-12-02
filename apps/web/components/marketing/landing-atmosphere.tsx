'use client';

/**
 * Ambient landing atmosphere: two soft blurred orbs drifting slowly
 * behind the hero/landing content, visible only on sm+ screens (the
 * band is one atmosphere surface, so the orbs layer on top of the
 * `bg-aura-light` wrapper). Pure decoration — `aria-hidden`, low
 * opacity, transform-only motion (ADR 0028).
 */

import { FloatingElement } from '@/components/motion/motion-primitives';

const ORB = (className: string) => (
  <div
    className={`pointer-events-none absolute rounded-full blur-3xl ${className}`}
    style={{ width: 480, height: 480 }}
  />
);

export function LandingAtmosphere() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* Warm orb, upper left */}
      <FloatingElement className="absolute -top-40 -left-32 opacity-50 dark:opacity-25" duration={18} distance={30}>
        {ORB('bg-[radial-gradient(circle_at_center,rgb(255_238_220/0.55)_0%,rgb(255_238_220/0)_70%)]')}
      </FloatingElement>
      {/* Cool orb, mid right */}
      <FloatingElement
        className="absolute top-1/3 -right-40 opacity-40 dark:opacity-20"
        duration={24}
        distance={24}
      >
        {ORB('bg-[radial-gradient(circle_at_center,rgb(219_231_247/0.5)_0%,rgb(219_231_247/0)_70%)]')}
      </FloatingElement>
      {/* Peach glow, lower center */}
      <FloatingElement className="absolute -bottom-48 left-1/4 opacity-30 dark:opacity-15" duration={20} distance={26}>
        {ORB('bg-[radial-gradient(circle_at_center,rgb(244_226_221/0.5)_0%,rgb(244_226_221/0)_70%)]')}
      </FloatingElement>
    </div>
  );
}
