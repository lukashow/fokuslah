'use client';

import { cn } from '@fokuslah/ui/lib/utils';
import { Badge } from '@/components/design';
import { segmentBadges, type CalendarSegment, type SegmentKind } from './localizer';

export interface RendererLabels {
  /** Accessible label for a block, e.g. "Task block: Read, Mon 14:00". */
  block: (segment: CalendarSegment) => string;
  /** Legend label per kind. */
  legend: (kind: SegmentKind) => string;
  auto: string;
  conflict: string;
  outside: string;
  unplaced: string;
}

/**
 * The event content: title + auto/conflict/outside/unplaced badges,
 * identical to the previous SegmentButton markup. RBC's `.rbc-event`
 * wrapper is the focusable control (role=button, keyboard handler);
 * this content must not nest another interactive element.
 */
export function SegmentEventContent({
  segment,
  labels,
  selected,
  compact = false,
}: {
  segment: CalendarSegment;
  labels: RendererLabels;
  selected?: boolean;
  compact?: boolean;
}) {
  if (segment.kind === 'availability') {
    // Availability is a background marker, not a calendar event.
    return (
      <span data-testid="calendar-availability-marker" className="sr-only">
        {segment.title}
      </span>
    );
  }
  const flags = segmentBadges(segment);
  return (
    <div
      data-testid={`calendar-block-${segment.kind}`}
      className={cn(
        'flex h-full w-full flex-col gap-0.5 overflow-hidden',
        compact ? 'px-1 text-[10px]' : 'px-1.5 py-1',
        selected && 'ring-2 ring-ink dark:ring-white',
      )}
    >
      <span className="block font-semibold">{segment.title}</span>
      {!compact ? (
        <span className="flex flex-wrap items-center gap-1">
          {flags.auto ? <Badge variant="lavender">{labels.auto}</Badge> : null}
          {flags.conflict ? <Badge variant="peach">{labels.conflict}</Badge> : null}
          {flags.outside ? <Badge variant="peach">{labels.outside}</Badge> : null}
          {flags.unplaced ? <Badge variant="peach">{labels.unplaced}</Badge> : null}
        </span>
      ) : null}
    </div>
  );
}

export type { CalendarSegment };
