import { describe, expect, it } from 'vitest';
import {
  CalendarRangeQuerySchema,
  CreateTaskBlockSchema,
  CalendarUpdatedEventSchema,
  CalendarViewSchema,
  CreateCalendarEventSchema,
  CreateFixedBlockSchema,
  CreateFlexibleBlockSchema,
  ReplaceAvailabilityWindowsSchema,
} from './index';

const color = 'blue';

describe('calendar contracts', () => {
  it('accepts an ordered range and rejects an inverted one', () => {
    expect(CalendarRangeQuerySchema.parse({ from: '2026-03-02', to: '2026-03-08' })).toEqual({
      from: '2026-03-02',
      to: '2026-03-08',
    });
    expect(() => CalendarRangeQuerySchema.parse({ from: '2026-03-08', to: '2026-03-02' })).toThrow(
      'from must not be after to',
    );
  });

  it('keeps availability on the 15-minute grid and ordered effective dates', () => {
    const valid = {
      windows: [
        {
          weekday: 'MONDAY',
          startTime: '09:00',
          endTime: '12:00',
          isPreferred: true,
          effectiveFrom: '2026-01-01',
          effectiveTo: '2026-03-01',
        },
      ],
    };
    expect(ReplaceAvailabilityWindowsSchema.parse(valid).windows).toHaveLength(1);
    expect(() =>
      ReplaceAvailabilityWindowsSchema.parse({
        windows: [{ ...valid.windows[0], startTime: '09:10' }],
      }),
    ).toThrow();
    expect(() =>
      ReplaceAvailabilityWindowsSchema.parse({
        windows: [{ ...valid.windows[0], effectiveFrom: '2026-04-01' }],
      }),
    ).toThrow('effectiveFrom must not be after effectiveTo');
    expect(() =>
      ReplaceAvailabilityWindowsSchema.parse({
        windows: [{ ...valid.windows[0], unknown: true }],
      }),
    ).toThrow();
  });

  it('validates fixed blocks', () => {
    const block = {
      title: 'Sleep',
      category: 'SLEEP',
      weekdays: ['MONDAY', 'TUESDAY'],
      startTime: '23:30',
      endTime: '07:00',
      color,
    };
    expect(CreateFixedBlockSchema.parse(block).weekdays).toEqual(['MONDAY', 'TUESDAY']);
    expect(() =>
      CreateFixedBlockSchema.parse({ ...block, weekdays: ['MONDAY', 'MONDAY'] }),
    ).toThrow('Weekdays must be unique');
    expect(() => CreateFixedBlockSchema.parse({ ...block, weekdays: [] })).toThrow();
    expect(() => CreateFixedBlockSchema.parse({ ...block, title: ' ' })).toThrow();
  });

  it('applies flexible block defaults and rejects off-grid values', () => {
    const parsed = CreateFlexibleBlockSchema.parse({
      title: 'Gym',
      category: 'EXERCISE',
      durationMinutes: 120,
      timesPerWeek: 3,
      color,
    });
    expect(parsed.allowedWeekdays).toHaveLength(7);
    expect(parsed.windowStart).toBe('08:00');
    expect(parsed.windowEnd).toBe('23:00');
    expect(parsed.isActive).toBe(true);
    expect(() =>
      CreateFlexibleBlockSchema.parse({
        title: 'Gym',
        category: 'EXERCISE',
        durationMinutes: 20,
        timesPerWeek: 3,
        color,
      }),
    ).toThrow();
    expect(() =>
      CreateFlexibleBlockSchema.parse({
        title: 'Gym',
        category: 'EXERCISE',
        durationMinutes: 60,
        timesPerWeek: 15,
        color,
      }),
    ).toThrow();
    expect(() =>
      CreateFlexibleBlockSchema.parse({
        title: 'Gym',
        category: 'EXERCISE',
        durationMinutes: 60,
        timesPerWeek: 3,
        windowStart: '20:00',
        windowEnd: '19:00',
        color,
      }),
    ).toThrow('windowStart must be before windowEnd');
  });

  it('orders event instants', () => {
    const event = {
      title: 'Exam',
      startsAt: '2026-03-02T09:00:00.000Z',
      endsAt: '2026-03-02T10:00:00.000Z',
      color,
    };
    expect(CreateCalendarEventSchema.parse(event).allDay).toBe(false);
    expect(() =>
      CreateCalendarEventSchema.parse({ ...event, endsAt: '2026-03-02T08:00:00.000Z' }),
    ).toThrow('endsAt must not be before startsAt');
  });

  it('keeps task blocks on the 15-minute grid within 15-240 minutes', () => {
    const block = {
      taskId: '11111111-1111-4111-8111-111111111111',
      startsAt: '2026-01-05T09:00:00.000Z',
      endsAt: '2026-01-05T10:00:00.000Z',
    };
    expect(CreateTaskBlockSchema.parse(block)).toMatchObject({ taskId: block.taskId });
    expect(() =>
      CreateTaskBlockSchema.parse({
        ...block,
        endsAt: '2026-01-05T09:10:00.000Z',
      }),
    ).toThrow();
    expect(() =>
      CreateTaskBlockSchema.parse({
        ...block,
        endsAt: '2026-01-05T14:00:00.000Z',
      }),
    ).toThrow();
    expect(() =>
      CreateTaskBlockSchema.parse({
        ...block,
        startsAt: '2026-01-05T09:00:30.000Z',
      }),
    ).toThrow();
  });

  it('parses the aggregated view and the realtime payload', () => {
    const instant = new Date('2026-03-02T08:00:00.000Z');
    const view = {
      from: '2026-03-02',
      to: '2026-03-02',
      availability: [{ startsAt: instant, endsAt: instant, isPreferred: false, isDefault: true }],
      fixed: [],
      events: [],
      flexible: [],
      taskBlocks: [],
      sessions: [],
      freeMinutesByDay: { '2026-03-02': 840 },
    };
    expect(CalendarViewSchema.parse(view).freeMinutesByDay['2026-03-02']).toBe(840);
    expect(
      CalendarUpdatedEventSchema.parse({
        from: '2026-03-02',
        to: '2026-03-08',
        reason: 'PLACEMENT',
      }),
    ).toMatchObject({ reason: 'PLACEMENT' });
    expect(() =>
      CalendarUpdatedEventSchema.parse({
        from: '2026-03-02',
        to: '2026-03-08',
        reason: 'OTHER',
      }),
    ).toThrow();
  });
});
