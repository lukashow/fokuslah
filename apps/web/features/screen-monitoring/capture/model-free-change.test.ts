import { describe, expect, it } from 'vitest';
import { ScreenCadence } from './cadence';
import { ModelFreeChange } from './model-free-change';
import { createModelFreeDetector, reviewedBoundDetector } from './model-free-detector';

// Exact, image-like baselines are permitted only here, on generated fixtures.
type Pixel = (x: number, y: number) => number;
const W = 288,
  H = 144;
function means(p: Pixel, w: number, h: number) {
  return Array.from({ length: w * h }, (_, i) => {
    const x0 = (i % w) * (W / w),
      y0 = Math.floor(i / w) * (H / h);
    let sum = 0;
    for (let y = y0; y < y0 + H / h; y++) for (let x = x0; x < x0 + W / w; x++) sum += p(x, y);
    return sum / ((W / w) * (H / h));
  });
}
function reference(a: Pixel, b: Pixel) {
  const hash = (p: Pixel) => {
    const g = means(p, 9, 8);
    return Array.from({ length: 64 }, (_, i) => {
      const j = Math.floor(i / 8) * 9 + (i % 8);
      return g[j] > g[j + 1];
    });
  };
  const ha = hash(a),
    hb = hash(b),
    x = means(a, 32, 18),
    y = means(b, 32, 18);
  const bits = ha.filter((v, i) => v !== hb[i]).length;
  const mae = x.reduce((n, v, i) => n + Math.abs(v - y[i]), 0) / x.length;
  // Unit-fixture tolerance only; not a blind acceptance budget.
  return { bits, mae, frozen: bits <= 1 && mae <= 1 };
}
function rgba(f: Pixel) {
  return Uint8ClampedArray.from(means(f, 32, 18).flatMap((v) => [v, v, v, 255]));
}
const dark: Pixel = () => 30,
  light: Pixel = () => 220;
const editor =
  (base: number): Pixel =>
  (x, y) =>
    base + (x < 45 || (y % 25 < 6 && x < 170) ? 50 : 0);
const feed =
  (base: number): Pixel =>
  (x, y) =>
    base + (x > 84 && y % 60 < 46 ? 50 : 0);
// Seeded reproducibility for this synthetic comparison, never a production basis.
function fresh() {
  let seed = 123;
  const indices = Uint16Array.from({ length: 256 }, () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed >>> 16;
  });
  return new ModelFreeChange(indices);
}
describe('synthetic reference vs model-free candidate (CR-0021)', () => {
  it('enables the reviewed 32-bit bound detector and distinguishes brightness even when dHash collides', () => {
    expect(reviewedBoundDetector()).toBe(createModelFreeDetector);
    expect(reference(dark, light)).toEqual({ bits: 0, mae: 190, frozen: false });
    expect(reference(dark, dark).frozen).toBe(true);
  });
  it.each([
    [dark, light],
    [editor(20), feed(20)],
    [editor(165), feed(165)],
  ] as const)('requests one check only after a sustained switch', (a, b) => {
    const change = fresh();
    const x = rgba(a),
      y = rgba(b);
    expect(reference(a, b).frozen).toBe(false);
    expect([0, 2000, 3999, 4000, 6000].map((t, i) => change.observe(i ? y : x, t))).toEqual([
      false,
      false,
      false,
      true,
      false,
    ]);
  });
  it('ignores a short alt-tab and caret noise; purge starts a fresh baseline', () => {
    const d = fresh();
    const a = rgba(dark),
      b = rgba(light);
    const caret = (x: number, y: number) => (x === 10 && y < 20 ? 255 : 30);
    // A two-row caret can flip two gradient comparisons despite a negligible MAE.
    expect(reference(dark, caret)).toMatchObject({ bits: 2, frozen: false });
    expect(reference(dark, caret).mae).toBeLessThan(1);
    expect([a, b, a, rgba(caret), a].map((v, i) => d.observe(v, i * 2000))).toEqual(
      Array(5).fill(false),
    );
    d.observe(b, 10000);
    d.purge();
    expect(d.observe(b, 12000)).toBe(false);
    expect(() => d.observe(new Uint8ClampedArray(2), 14000)).toThrow();
  });
  it.each([10, 30, 60])(
    'never lets settling video or scrolling postpone a %i s heartbeat',
    (seconds) => {
      const d = fresh(),
        cadence = new ScreenCadence();
      cadence.configure(seconds);
      const sent: number[] = [];
      for (let t = 0; t <= seconds * 1000; t += 2000) {
        const sample = rgba((x, y) => ((x + (t / 2000) * 31) % 150 < 75 ? 45 : 185) + (y % 5));
        if (d.observe(sample, t)) cadence.change();
        if (cadence.take(t)) sent.push(t);
      }
      expect(sent).toEqual([0, seconds * 1000]);
      cadence.evidence(1, seconds * 1000);
      expect(cadence.take(seconds * 1000 + 4999)).toBe(false);
      expect(cadence.take(seconds * 1000 + 5000)).toBe(true);
    },
  );
  it('expires an old anchor and pending transition even if an idle worker timer was delayed', () => {
    const d = fresh(),
      a = rgba(dark),
      b = rgba(light);
    expect(d.observe(a, 0)).toBe(false);
    expect(d.observe(b, 58000)).toBe(false);
    expect(d.observe(b, 60000)).toBe(false);
    expect(d.observe(b, 62000)).toBe(false);
  });
  it('does not infer meaning from identical pixels in two unrelated apps', () => {
    const d = fresh(),
      frame = rgba(editor(25));
    expect([0, 2000, 4000].map((t) => d.observe(frame, t))).toEqual([false, false, false]);
  });
});
