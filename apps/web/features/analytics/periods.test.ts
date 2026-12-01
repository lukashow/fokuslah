import { describe, expect, it } from 'vitest';
import { rangeFor, shiftAnchor, todayIn } from './periods';

describe('analytics period ranges (BR-GEN-03/BR-GOAL-02)', () => {
  it('uses the user week start instead of a hard-coded Monday', () => {
    expect(rangeFor('WEEK', '2026-12-01', 'MONDAY')).toEqual({
      from: '2026-11-30',
      to: '2026-12-06',
      granularity: 'DAY',
      goalPeriod: 'WEEKLY',
    });
    expect(rangeFor('WEEK', '2026-12-01', 'SUNDAY')).toEqual({
      from: '2026-11-29',
      to: '2026-12-05',
      granularity: 'DAY',
      goalPeriod: 'WEEKLY',
    });
  });

  it('uses calendar months and the daily anchor unchanged', () => {
    expect(rangeFor('MONTH', '2026-12-15', 'MONDAY')).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
      granularity: 'WEEK',
      goalPeriod: 'MONTHLY',
    });
    expect(rangeFor('DAY', '2026-12-15', 'SUNDAY')).toEqual({
      from: '2026-12-15',
      to: '2026-12-15',
      granularity: 'DAY',
      goalPeriod: 'DAILY',
    });
  });

  it('shifts anchors without leaking the browser timezone', () => {
    expect(shiftAnchor('DAY', '2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftAnchor('WEEK', '2026-12-01', -1)).toBe('2026-11-24');
    expect(shiftAnchor('MONTH', '2026-01-31', 1)).toBe('2026-02-28');
    expect(shiftAnchor('MONTH', '2026-12-15', 1)).toBe('2027-01-15');
  });

  it('formats today in the requested timezone', () => {
    const instant = new Date('2026-11-30T16:30:00.000Z');
    expect(todayIn('Asia/Kuala_Lumpur', instant)).toBe('2026-12-01');
    expect(todayIn('UTC', instant)).toBe('2026-11-30');
  });
});
