import { expect, it, vi } from 'vitest';
import {
  inspectUntil,
  inspectProjection,
  type VerifiedProjectionBundle,
} from './sensitive-screen-veto';
const x = Float32Array.of(0, 2),
  y = Float32Array.of(3, 0);
const fixture: VerifiedProjectionBundle = {
  space: 'synthetic-test-only',
  dimension: 2,
  threshold: 0.8,
  text: { banking: x, login: x, password: x, card: x, otp: x },
};
it('discards late worker clearance after timeout or manual pause', async () => {
  vi.useFakeTimers();
  try {
    for (const pause of [true, false]) {
      const scope = new AbortController();
      let reply: ((v: 'CLEAR') => void) | undefined;
      const inspect = vi.fn(
        (_frame: Blob, _signal: AbortSignal) =>
          new Promise<'CLEAR'>((r) => {
            reply = r;
          }),
      );
      const result = inspectUntil(inspect, new Blob(), scope.signal, 100);
      if (pause) scope.abort();
      else await vi.advanceTimersByTimeAsync(100);
      expect(await result).toBe('UNAVAILABLE');
      expect(inspect.mock.calls[0]?.[1].aborted).toBe(true);
      reply?.('CLEAR');
    }
  } finally {
    vi.useRealTimers();
  }
});
it('compares in the same projection space and vetoes a match in any sensitive class', () => {
  expect(inspectProjection(y, fixture.space, fixture)).toBe('CLEAR');
  for (const key of Object.keys(fixture.text)) {
    expect(
      inspectProjection(y, fixture.space, { ...fixture, text: { ...fixture.text, [key]: y } }),
    ).toBe('SENSITIVE');
  }
});
it('never clears missing, incompatible, zero-norm or nonfinite projection data', () => {
  expect(inspectProjection(y, fixture.space, undefined)).toBe('UNAVAILABLE');
  expect(inspectProjection(y, 'different-checkpoint', fixture)).toBe('UNAVAILABLE');
  for (const bad of [Float32Array.of(0, 0), Float32Array.of(NaN, 0), Float32Array.of(1)]) {
    expect(inspectProjection(bad, fixture.space, fixture)).toBe('UNAVAILABLE');
    expect(
      inspectProjection(y, fixture.space, { ...fixture, text: { ...fixture.text, otp: bad } }),
    ).toBe('UNAVAILABLE');
  }
});
