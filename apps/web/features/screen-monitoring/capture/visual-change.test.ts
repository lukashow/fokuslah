import { describe, expect, it } from 'vitest';
import { distance, makeSketch, VisualChange } from './visual-change';
describe('local visual gate (no provider evidence)', () => {
  it('seeds once, ignores tiny edits, coalesces a semantic shift', () => {
    const g = new VisualChange();
    expect(g.observe(0, 0)).toBe(false);
    expect(g.needsInference(15)).toBe(false);
    expect(g.needsInference(31)).toBe(true);
    expect(g.observe(31, 63)).toBe(true);
    expect(g.needsInference(31)).toBe(false);
  });
  it('ignores continuous semantically similar motion but dispatches after it settles', () => {
    const g = new VisualChange();
    g.observe(0, 0);
    expect(g.observe(255, 1)).toBe(false);
    expect(g.observe(65280, 3)).toBe(false);
    expect(g.observe(65280, 3)).toBe(true);
    expect(g.needsInference(65280)).toBe(false);
  });
  it('expires an unchanged baseline after 60 seconds', () => {
    let now = 0;
    const gate = new VisualChange(() => now);
    gate.observe(0, 0);
    now = 59999;
    expect(gate.needsInference(0)).toBe(false);
    now = 60000;
    expect(gate.needsInference(0)).toBe(true);
    expect(gate.observe(255, 255)).toBe(false);
  });
  it('works with signed bit masks and rejects invalid model vectors', () => {
    expect(distance(0, -1)).toBe(32);
    const s = makeSketch();
    expect(() => s.semantic(new Float32Array([1]))).toThrow();
    expect(() => s.semantic(new Float32Array(768).fill(NaN))).toThrow();
    expect(() => s.semantic(new Float32Array(768))).toThrow();
  });
});
