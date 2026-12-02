'use client';

/**
 * Landing header bar: transparent while the page sits at the very top
 * (the aura background shows through), then sticky with the frosted
 * glass surface once the visitor scrolls. Scroll state via framer's
 * `useScroll` (allowed on the marketing surface, ADR 0028).
 */

import { useMotionValueEvent, useScroll } from 'framer-motion';
import { useEffect, useState, type ReactNode } from 'react';
import { cn } from '@fokuslah/ui/lib/utils';

export function LandingHeaderBar({ children }: { children: ReactNode }) {
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);

  useMotionValueEvent(scrollY, 'change', (value) => {
    const next = value > 8;
    setScrolled((current) => (current === next ? current : next));
  });

  // First paint before hydration: assume the top of the page.
  useEffect(() => {
    setScrolled(window.scrollY > 8);
  }, []);

  return (
    <header
      className={cn(
        'relative z-50 transition-colors duration-300',
        scrolled
          ? 'sticky top-0 border-b border-black/5 bg-white/70 backdrop-blur-md dark:border-white/10 dark:bg-[#16161a]/80'
          : 'border-b border-transparent bg-transparent',
      )}
    >
      {children}
    </header>
  );
}
