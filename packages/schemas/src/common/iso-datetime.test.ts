import { describe, expect, it } from 'vitest';
import { isoDateTime } from './iso-datetime';

describe('isoDateTime', () => {
  it('serializes a Date to an ISO-8601 UTC string', () => {
    const date = new Date('2026-12-01T08:30:00.000Z');
    expect(isoDateTime().parse(date)).toBe('2026-12-01T08:30:00.000Z');
  });

  it('rejects a raw string on the internal (Date) side', () => {
    expect(() => isoDateTime().parse('2026-12-01T08:30:00.000Z')).toThrow();
  });
});
