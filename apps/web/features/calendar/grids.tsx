'use client';

import type { ReactNode } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { cn } from '@fokuslah/ui/lib/utils';
import { Badge } from '@/components/design';

export const PX_PER_MINUTE = 0.9;

export type SegmentKind = 'availability' | 'fixed' | 'event' | 'flexible' | 'taskBlock';

export interface CalendarSegment {
  id: string;
  kind: SegmentKind;
  title: string;
  date: string;
  startMinutes: number;
  endMinutes: number;
  isPreferred?: boolean;
  isDefault?: boolean;
  placedBy?: 'AUTO' | 'USER';
  warning?: string | null;
  hasConflict?: boolean;
  status?: string;
  taskId?: string;
  outsideAvailability?: boolean;
}

export interface GridLabels {
  hours: (hour: number) => string;
  dayHeading: (date: string) => string;
  block: (segment: CalendarSegment) => string;
  auto: string;
  conflict: string;
  outside: string;
  unplaced: string;
}

const KIND_STYLES: Record<SegmentKind, string> = {
  availability: 'bg-sage/40',
  fixed: 'bg-lavender/80 border border-lavender',
  event: 'bg-sky/80 border border-sky',
  flexible: 'border border-dashed border-violet-400 bg-white/70 dark:bg-white/10',
  taskBlock: 'bg-ink text-white dark:bg-white dark:text-ink',
};

function position(segment: { startMinutes: number; endMinutes: number }) {
  return {
    top: segment.startMinutes * PX_PER_MINUTE,
    height: Math.max((segment.endMinutes - segment.startMinutes) * PX_PER_MINUTE, 16),
  };
}

function SegmentButton({
  segment,
  selected,
  onSelect,
  labels,
}: {
  segment: CalendarSegment;
  selected: boolean;
  onSelect: (segment: CalendarSegment) => void;
  labels: GridLabels;
}) {
  return (
    <button
      type="button"
      data-testid={`calendar-block-${segment.kind}`}
      aria-pressed={selected}
      aria-label={labels.block(segment)}
      onClick={() => onSelect(segment)}
      style={position(segment)}
      className={cn(
        'absolute inset-x-1 z-10 overflow-hidden rounded-control px-1.5 py-1 text-left text-[11px] leading-tight',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink dark:focus-visible:outline-white',
        KIND_STYLES[segment.kind],
        selected && 'ring-2 ring-ink dark:ring-white',
      )}
    >
      <span className="block truncate font-semibold">{segment.title}</span>
      <span className="mt-0.5 flex flex-wrap items-center gap-1">
        {segment.placedBy === 'AUTO' ? <Badge variant="lavender">{labels.auto}</Badge> : null}
        {segment.hasConflict ? <Badge variant="peach">{labels.conflict}</Badge> : null}
        {segment.outsideAvailability ? <Badge variant="peach">{labels.outside}</Badge> : null}
        {segment.warning ? <Badge variant="peach">{labels.unplaced}</Badge> : null}
      </span>
    </button>
  );
}

function DayColumn({
  date,
  segments,
  selectedId,
  onSelect,
  labels,
}: {
  date: string;
  segments: CalendarSegment[];
  selectedId: string | null;
  onSelect: (segment: CalendarSegment) => void;
  labels: GridLabels;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `day:${date}` });
  return (
    <div
      ref={setNodeRef}
      data-testid={`calendar-day-${date}`}
      data-over={isOver ? 'true' : undefined}
      className={cn(
        'relative min-w-0 border-l border-black/5 last:border-r dark:border-white/10',
        isOver && 'bg-ink/5 dark:bg-white/10',
      )}
      style={{ height: 24 * 60 * PX_PER_MINUTE }}
    >
      {segments.map((segment) =>
        segment.kind === 'availability' ? (
          <div
            key={segment.id}
            aria-hidden="true"
            style={position(segment)}
            className={cn(
              'pointer-events-none absolute inset-x-0',
              segment.isPreferred ? 'bg-sage/70' : KIND_STYLES.availability,
            )}
          />
        ) : (
          <SegmentButton
            key={segment.id}
            segment={segment}
            selected={segment.id === selectedId}
            onSelect={onSelect}
            labels={labels}
          />
        ),
      )}
    </div>
  );
}

export function WeekGrid({
  days,
  segments,
  selectedId,
  onSelect,
  labels,
  dayHeading,
}: {
  days: string[];
  segments: CalendarSegment[];
  selectedId: string | null;
  onSelect: (segment: CalendarSegment) => void;
  labels: GridLabels;
  dayHeading: (date: string) => ReactNode;
}) {
  const byDay = new Map<string, CalendarSegment[]>();
  for (const segment of segments) {
    const list = byDay.get(segment.date) ?? [];
    list.push(segment);
    byDay.set(segment.date, list);
  }
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[640px]">
        <div
          className="grid"
          style={{ gridTemplateColumns: `56px repeat(${days.length}, minmax(0, 1fr))` }}
        >
          <div aria-hidden="true" />
          {days.map((date) => (
            <div
              key={date}
              className="border-l border-black/5 px-2 pb-2 text-center text-xs font-semibold text-ink dark:border-white/10 dark:text-white"
            >
              {dayHeading(date)}
            </div>
          ))}
        </div>
        <div
          className="relative grid"
          style={{
            gridTemplateColumns: `56px repeat(${days.length}, minmax(0, 1fr))`,
            backgroundImage:
              'repeating-linear-gradient(to bottom, rgba(0,0,0,0.06) 0 1px, transparent 1px ' +
              60 * PX_PER_MINUTE +
              'px)',
          }}
        >
          <div className="relative">
            {Array.from({ length: 24 }, (_, hour) => (
              <span
                key={hour}
                className="absolute right-2 -translate-y-1/2 text-[10px] tabular-nums text-muted-foreground"
                style={{ top: hour * 60 * PX_PER_MINUTE }}
              >
                {labels.hours(hour)}
              </span>
            ))}
          </div>
          {days.map((date) => (
            <DayColumn
              key={date}
              date={date}
              segments={byDay.get(date) ?? []}
              selectedId={selectedId}
              onSelect={onSelect}
              labels={labels}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export function MonthGrid({
  days,
  month,
  segments,
  freeMinutesByDay,
  onSelectDay,
  labels,
  dayHeading,
}: {
  days: string[];
  month: string;
  segments: CalendarSegment[];
  freeMinutesByDay: Record<string, number>;
  onSelectDay: (date: string) => void;
  labels: GridLabels & {
    summary: (date: string, blocks: number, minutes: number) => string;
    listTitle: string;
  };
  dayHeading: (date: string | number) => ReactNode;
}) {
  const counts = new Map<string, { blocks: number; minutes: number }>();
  for (const segment of segments) {
    if (segment.kind !== 'taskBlock') continue;
    const current = counts.get(segment.date) ?? { blocks: 0, minutes: 0 };
    current.blocks += 1;
    current.minutes += segment.endMinutes - segment.startMinutes;
    counts.set(segment.date, current);
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-7 gap-1">
        {days.map((date) => {
          const count = counts.get(date) ?? { blocks: 0, minutes: 0 };
          const outside = date.slice(0, 7) !== month.slice(0, 7);
          return (
            <button
              key={date}
              type="button"
              aria-label={labels.summary(date, count.blocks, count.minutes)}
              onClick={() => onSelectDay(date)}
              className={cn(
                'flex min-h-20 flex-col items-start gap-1 rounded-tile border border-black/5 p-2 text-left text-xs transition-colors hover:bg-white/70 focus-visible:outline-2 focus-visible:outline-ink dark:border-white/10 dark:hover:bg-white/10 dark:focus-visible:outline-white',
                outside && 'opacity-50',
              )}
            >
              <span className="font-semibold text-ink dark:text-white">{dayHeading(date)}</span>
              {count.blocks > 0 ? (
                <span className="text-muted-foreground">
                  {count.blocks} · {count.minutes} min
                </span>
              ) : null}
              {freeMinutesByDay[date] !== undefined ? (
                <span className="text-[10px] text-muted-foreground">
                  {freeMinutesByDay[date]} min
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <details className="rounded-tile border border-black/5 p-3 text-sm dark:border-white/10">
        <summary className="cursor-pointer font-medium text-ink dark:text-white">
          {labels.listTitle}
        </summary>
        <ul className="mt-2 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
          {days.map((date) => {
            const count = counts.get(date) ?? { blocks: 0, minutes: 0 };
            return <li key={date}>{labels.summary(date, count.blocks, count.minutes)}</li>;
          })}
        </ul>
      </details>
    </div>
  );
}
