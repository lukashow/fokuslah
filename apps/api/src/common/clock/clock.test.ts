import { expect, it } from 'vitest';
import { FakeClock } from './clock';

it('advances deterministic time without exposing mutable clock state', () => {
  const time = new Date('2025-01-01T00:00:00Z');
  const clock = new FakeClock(time);
  time.setTime(0);
  clock.now().setTime(0);
  clock.advance(2000);
  expect(clock.now().toISOString()).toBe('2025-01-01T00:00:02.000Z');
  clock.setNow(time);
  expect(clock.now().getTime()).toBe(0);
});
