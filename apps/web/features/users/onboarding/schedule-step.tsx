'use client';

import { useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import type { Weekday } from '@fokuslah/shared';
import { Icon, Input, TimePicker } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';
import { Badge, PillButton } from '@/components/design';
import {
  DAYS,
  DAY_PRESETS,
  describeDays,
  sameDays,
  type OnboardingDraft,
  type TimeWindowKey,
} from './types';
import {
  recommendSchedule,
  type Alertness,
  type Commitment,
  type FocusSpan,
  type ScheduleRecommendation,
} from './schedule-recommendation';

const WINDOW_KEYS: TimeWindowKey[] = ['EARLY', 'MORNING', 'AFTERNOON', 'EVENING', 'LATE', 'CUSTOM'];
const ALERTNESS: Alertness[] = ['EARLY', 'MIDDAY', 'AFTERNOON', 'NIGHT'];
const COMMITMENTS: Commitment[] = ['NONE', 'MORNING', 'AFTERNOON', 'EVENING'];
const SPANS: FocusSpan[] = ['SHORT', 'MEDIUM', 'LONG'];

export function ScheduleStep({
  draft,
  onDays,
  onWindows,
  onTime,
}: {
  draft: OnboardingDraft;
  onDays: (days: Weekday[]) => void;
  onWindows: (windows: TimeWindowKey[]) => void;
  onTime: (field: 'startTime' | 'endTime', value: string) => void;
}) {
  const t = useTranslations('onboarding.schedule');
  const reduced = useReducedMotion();
  const [aiOpen, setAiOpen] = useState(false);
  const [alertness, setAlertness] = useState<Alertness>('MIDDAY');
  const [commitment, setCommitment] = useState<Commitment>('NONE');
  const [span, setSpan] = useState<FocusSpan>('MEDIUM');
  const [note, setNote] = useState('');
  const [recommendation, setRecommendation] = useState<ScheduleRecommendation | null>(null);
  const daysRef = useRef<HTMLFieldSetElement>(null);
  const windowRef = useRef<HTMLFieldSetElement>(null);

  const preset = describeDays(draft.days);
  const toggleDay = (day: Weekday) => {
    onDays(
      draft.days.includes(day) ? draft.days.filter((item) => item !== day) : [...draft.days, day],
    );
  };

  const daysSummary =
    preset === 'NONE'
      ? t('pickDays')
      : preset === 'CUSTOM'
        ? draft.days.map((day) => t(`dayShort.${day}`)).join(', ')
        : t(`presets.${preset}`);

  const windowSummary =
    draft.windows.length === 0
      ? t('pickWindow')
      : draft.windows
          .map((key) =>
            key === 'CUSTOM'
              ? t('customWindow', { start: draft.startTime, end: draft.endTime })
              : t(`windows.${key}.label`),
          )
          .join(', ');

  const generate = () => {
    setRecommendation(
      recommendSchedule({ alertness, commitment, span, note: note.trim() || undefined }),
    );
  };

  const applyRecommendation = () => {
    if (!recommendation) return;
    onDays(recommendation.days);
    onTime('startTime', recommendation.startTime);
    onTime('endTime', recommendation.endTime);
    onWindows(['CUSTOM']);
    setAiOpen(false);
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          {t('eyebrow')}
        </p>
        <h1 className="mt-2 text-3xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[34px]">
          {t('title')}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>

      <p className="max-w-2xl text-base leading-relaxed text-ink dark:text-white">
        {t('sentence.start')}{' '}
        <button
          type="button"
          onClick={() => daysRef.current?.scrollIntoView({ block: 'nearest' })}
          className="inline-flex items-center gap-1 rounded-control border border-dashed border-ink/40 px-2 py-0.5 align-baseline text-sm font-medium underline-offset-2 hover:bg-black/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 dark:border-white/40 dark:hover:bg-white/[0.05]"
        >
          {daysSummary}
        </button>
        {', '}
        {t('sentence.middle')}{' '}
        <button
          type="button"
          onClick={() => windowRef.current?.scrollIntoView({ block: 'nearest' })}
          className="inline-flex items-center gap-1 rounded-control border border-dashed border-ink/40 px-2 py-0.5 align-baseline text-sm font-medium underline-offset-2 hover:bg-black/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 dark:border-white/40 dark:hover:bg-white/[0.05]"
        >
          {windowSummary}
        </button>{' '}
        {t('sentence.end')}
      </p>

      <fieldset ref={daysRef} className="flex flex-col gap-3">
        <legend className="text-sm font-medium text-ink dark:text-white">{t('daysLabel')}</legend>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['WEEKDAYS', DAY_PRESETS.WEEKDAYS],
              ['WEEKENDS', DAY_PRESETS.WEEKENDS],
              ['EVERY_DAY', DAY_PRESETS.EVERY_DAY],
            ] as const
          ).map(([key, days]) => (
            <button
              key={key}
              type="button"
              aria-pressed={sameDays(draft.days, days)}
              onClick={() => onDays([...days])}
              className={cn(
                'rounded-control border px-3 py-1.5 text-xs font-medium transition-colors',
                'border-black/10 text-muted-foreground hover:border-black/25 hover:text-ink dark:border-white/15 dark:text-white/60 dark:hover:border-white/30 dark:hover:text-white',
                sameDays(draft.days, days) &&
                  'border-ink bg-ink text-white hover:text-white dark:border-white dark:bg-white dark:text-ink',
              )}
            >
              {t(`presets.${key}`)}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {DAYS.map((day) => {
            const selected = draft.days.includes(day);
            return (
              <button
                key={day}
                type="button"
                aria-pressed={selected}
                aria-label={t(`daysLong.${day}`)}
                onClick={() => toggleDay(day)}
                className={cn(
                  'grid size-10 place-items-center rounded-control border text-xs font-semibold transition-colors',
                  'border-black/10 text-muted-foreground hover:border-black/25 hover:text-ink dark:border-white/15 dark:text-white/60 dark:hover:border-white/30 dark:hover:text-white',
                  selected &&
                    'border-ink bg-lavender text-ink hover:text-ink dark:border-lavender dark:bg-lavender/20 dark:text-white',
                )}
              >
                {t(`dayShort.${day}`)[0]}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset ref={windowRef} className="flex flex-col gap-3">
        <legend className="text-sm font-medium text-ink dark:text-white">{t('windowLabel')}</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {WINDOW_KEYS.map((key) => {
            const selected = draft.windows.includes(key);
            return (
              <button
                key={key}
                type="button"
                aria-pressed={selected}
                onClick={() =>
                  onWindows(
                    selected
                      ? draft.windows.filter((item) => item !== key)
                      : [...draft.windows, key],
                  )
                }
                className={cn(
                  'flex items-center justify-between gap-3 rounded-tile border px-4 py-3 text-left transition-colors',
                  'border-black/10 hover:border-black/25 dark:border-white/15 dark:hover:border-white/30',
                  selected && 'border-ink bg-lavender/50 dark:border-lavender dark:bg-lavender/15',
                )}
              >
                <span className="flex flex-col">
                  <span className="text-sm font-medium text-ink dark:text-white">
                    {t(`windows.${key}.label`)}
                  </span>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {key === 'CUSTOM'
                      ? t('customWindow', { start: draft.startTime, end: draft.endTime })
                      : t(`windows.${key}.time`)}
                  </span>
                </span>
                {selected ? <Icon name="check" className="size-4 shrink-0" /> : null}
              </button>
            );
          })}
        </div>
        {draft.windows.includes('CUSTOM') ? (
          <div className="flex flex-wrap items-end gap-3 rounded-tile border border-black/10 p-4 dark:border-white/15">
            <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
              {t('from')}
              <TimePicker
                value={draft.startTime}
                aria-label={t('from')}
                onValueChange={(value) => onTime('startTime', value)}
              />
            </label>
            <span aria-hidden="true" className="pb-2 text-muted-foreground">
              –
            </span>
            <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
              {t('to')}
              <TimePicker
                value={draft.endTime}
                aria-label={t('to')}
                onValueChange={(value) => onTime('endTime', value)}
              />
            </label>
          </div>
        ) : null}
      </fieldset>

      <div className="flex flex-col gap-3">
        <PillButton
          variant="ghost"
          size="sm"
          className="w-fit px-0 hover:bg-transparent"
          aria-expanded={aiOpen}
          onClick={() => setAiOpen((open) => !open)}
        >
          <Icon name="message-chatbot" className="size-4" />
          {aiOpen ? t('ai.hide') : t('ai.open')}
        </PillButton>

        <AnimatePresence initial={false}>
          {aiOpen ? (
            <motion.div
              initial={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
              animate={reduced ? { opacity: 1 } : { height: 'auto', opacity: 1 }}
              exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="flex flex-col gap-4 rounded-tile border border-black/10 bg-black/[0.015] p-4 dark:border-white/15 dark:bg-white/[0.02]">
                <div className="flex items-center gap-2">
                  <Icon name="message-chatbot" className="size-4" />
                  <h2 className="text-sm font-semibold text-ink dark:text-white">
                    {t('ai.title')}
                  </h2>
                  <Badge variant="sage" className="ml-auto">
                    {t('ai.local')}
                  </Badge>
                </div>

                <AiQuestion
                  label={t('ai.alertness')}
                  options={ALERTNESS}
                  value={alertness}
                  onChange={setAlertness}
                  translate={(value) => t(`ai.alertnessOptions.${value}`)}
                />
                <AiQuestion
                  label={t('ai.commitment')}
                  options={COMMITMENTS}
                  value={commitment}
                  onChange={setCommitment}
                  translate={(value) => t(`ai.commitmentOptions.${value}`)}
                />
                <AiQuestion
                  label={t('ai.span')}
                  options={SPANS}
                  value={span}
                  onChange={setSpan}
                  translate={(value) => t(`ai.spanOptions.${value}`)}
                />

                <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
                  {t('ai.note')}
                  <Input
                    value={note}
                    maxLength={160}
                    placeholder={t('ai.notePlaceholder')}
                    onChange={(event) => setNote(event.target.value)}
                  />
                </label>

                <PillButton size="sm" className="w-fit" onClick={generate}>
                  {t('ai.generate')}
                </PillButton>

                {recommendation ? (
                  <motion.div
                    initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="flex flex-col gap-3 rounded-tile border border-sage bg-sage/30 p-4 dark:border-sage/40 dark:bg-sage/10"
                  >
                    <p className="text-sm font-medium tabular-nums text-ink dark:text-white">
                      {t('ai.recommended', {
                        start: recommendation.startTime,
                        end: recommendation.endTime,
                      })}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t(
                        `ai.rationale.${recommendation.rationale}`,
                        recommendation.rationaleParams,
                      )}
                    </p>
                    <PillButton
                      size="sm"
                      variant="sage"
                      className="w-fit"
                      onClick={applyRecommendation}
                    >
                      {t('ai.use')}
                    </PillButton>
                  </motion.div>
                ) : null}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}

function AiQuestion<T extends string>({
  label,
  options,
  value,
  onChange,
  translate,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  translate: (value: T) => string;
}) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="text-xs font-medium text-muted-foreground">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={value === option}
            onClick={() => onChange(option)}
            className={cn(
              'rounded-control border px-2.5 py-1 text-xs transition-colors',
              'border-black/10 text-muted-foreground hover:border-black/25 hover:text-ink dark:border-white/15 dark:text-white/60 dark:hover:border-white/30 dark:hover:text-white',
              value === option &&
                'border-ink bg-ink text-white hover:text-white dark:border-white dark:bg-white dark:text-ink',
            )}
          >
            {translate(option)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
