'use client';

import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import { PillButton } from '@/components/design';

/**
 * First-run dashboard tour. `nextstepjs` is not part of the approved dependency
 * set (architecture/overview.md §8), so this is a small dependency-free
 * spotlight tour with the same contract: the launch screen stores a pending
 * flag, and the dashboard consumes it once. Steps skip themselves when their
 * anchor is absent (for example on a narrow layout).
 */
export const TOUR_PENDING_KEY = 'fokuslah:onboarding-tour';

const STEPS = [
  { id: 'nav', selector: '[data-tour="nav"]' },
  { id: 'focus', selector: '[data-tour="quick-focus"]' },
  { id: 'summary', selector: '[data-tour="summary"]' },
  { id: 'plan', selector: '[data-tour="plan"]' },
] as const;

export function GuidedTour() {
  const t = useTranslations('dashboard.tour');
  const [active, setActive] = useState(false);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    if (localStorage.getItem(TOUR_PENDING_KEY) === '1') {
      // Consume immediately so a reload never restarts the tour unexpectedly.
      localStorage.removeItem(TOUR_PENDING_KEY);
      setActive(true);
    }
  }, []);

  const finish = useCallback(() => {
    setActive(false);
    setRect(null);
  }, []);

  useEffect(() => {
    if (!active) return;
    const step = STEPS[index];
    if (!step) {
      finish();
      return;
    }
    const measure = () => {
      const element = document.querySelector(step.selector);
      if (!element) {
        if (index < STEPS.length - 1) setIndex((current) => current + 1);
        else finish();
        return;
      }
      setRect(element.getBoundingClientRect());
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [active, index, finish]);

  if (!mounted || !active || !rect) return null;

  const step = STEPS[index];
  const tooltipWidth = 320;
  const above = rect.bottom + 220 > window.innerHeight;
  const top = above
    ? Math.max(12, rect.top - 200)
    : Math.min(window.innerHeight - 210, rect.bottom + 14);
  const left = Math.min(
    Math.max(12, rect.left),
    Math.max(12, window.innerWidth - tooltipWidth - 12),
  );
  const last = index === STEPS.length - 1;

  return createPortal(
    <div className="fixed inset-0 z-[70] pointer-events-none">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed rounded-tile border-2 border-white/90 transition-all duration-200"
        style={{
          top: rect.top - 6,
          left: rect.left - 6,
          width: rect.width + 12,
          height: rect.height + 12,
          boxShadow: '0 0 0 9999px rgba(10, 10, 12, 0.45)',
        }}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="guided-tour-title"
        className="pointer-events-auto fixed w-[320px] rounded-card border border-black/10 bg-white p-5 text-ink shadow-xl dark:border-white/15 dark:bg-[#1d1e24] dark:text-white"
        style={{ top, left }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            {t('step', { current: index + 1, total: STEPS.length })}
          </span>
          <button
            type="button"
            onClick={finish}
            aria-label={t('skip')}
            className="grid size-7 place-items-center rounded-control text-muted-foreground transition hover:bg-black/5 hover:text-ink dark:hover:bg-white/10 dark:hover:text-white"
          >
            <Icon name="x" className="size-3.5" />
          </button>
        </div>
        <h2 id="guided-tour-title" className="mt-2 text-lg font-semibold tracking-tight">
          {t(`steps.${step.id}.title`)}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{t(`steps.${step.id}.body`)}</p>
        <div className="mt-4 flex items-center justify-between gap-2">
          <PillButton variant="ghost" size="sm" onClick={finish}>
            {t('skip')}
          </PillButton>
          <PillButton
            size="sm"
            onClick={() => (last ? finish() : setIndex((current) => current + 1))}
          >
            {last ? t('done') : t('next')}
          </PillButton>
        </div>
      </div>
    </div>,
    document.body,
  );
}
