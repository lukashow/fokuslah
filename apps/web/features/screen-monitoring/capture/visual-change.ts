// Local evaluation thresholds, not classification or evidence thresholds (ADR 0021).
// 32 comparisons; six differing random hyperplanes approximate a cosine below ~0.83.
const PIXEL_BITS = 5,
  SEMANTIC_BITS = 6;
export function distance(a: number, b: number) {
  let bits = (a ^ b) >>> 0,
    n = 0;
  while (bits) {
    bits &= bits - 1;
    n++;
  }
  return n;
}
// Only these short randomized signatures survive an observation, never pixels or vectors.
export class VisualChange {
  private anchor?: { pixel: number; semantic: number };
  private previous?: number;
  private expiresAt = -Infinity;
  constructor(
    private readonly now = () => performance.now(),
    private readonly onBaseline?: (ttl: number) => void,
  ) {}
  purge() {
    this.anchor = undefined;
    this.previous = undefined;
    this.expiresAt = -Infinity;
  }
  private expire() {
    if (this.now() >= this.expiresAt) this.purge();
  }
  needsInference(pixel: number) {
    this.expire();
    if (!this.anchor || distance(pixel, this.anchor.pixel) >= PIXEL_BITS) return true;
    this.previous = pixel;
    return false;
  }
  observe(pixel: number, semantic: number) {
    this.expire();
    const anchor = this.anchor;
    const moved = !!anchor && distance(pixel, anchor.pixel) >= PIXEL_BITS;
    const settled = this.previous !== undefined && distance(pixel, this.previous) < PIXEL_BITS;
    const changed = moved && (settled || distance(semantic, anchor.semantic) >= SEMANTIC_BITS);
    this.previous = pixel;
    if (!anchor || changed) {
      this.anchor = { pixel, semantic };
      const ttl = 60000;
      this.expiresAt = this.now() + ttl;
      this.onBaseline?.(ttl);
    }
    return changed;
  }
}

export function makeSketch() {
  const selectors = crypto.getRandomValues(new Uint16Array(32));
  const cuts = crypto.getRandomValues(new Uint8Array(32));
  const planes = crypto.getRandomValues(new Uint8Array(32 * 768));
  return {
    pixel(rgba: Uint8ClampedArray) {
      if (rgba.length !== 8 * 8 * 4) throw new Error('Invalid pixel input');
      let result = 0;
      for (let bit = 0; bit < 32; bit++) {
        const index = selectors[bit] % (8 * 8 * 3);
        const value = rgba[Math.floor(index / 3) * 4 + (index % 3)];
        if (value > cuts[bit]) result |= 1 << bit;
      }
      return result;
    },
    semantic(vector: Float32Array) {
      if (vector.length !== 768 || !vector.every(Number.isFinite) || !vector.some((x) => x !== 0))
        throw new Error('Invalid pooler output');
      let result = 0;
      for (let bit = 0; bit < 32; bit++) {
        let sum = 0;
        for (let i = 0; i < 768; i++) sum += vector[i] * (planes[bit * 768 + i] - 127.5);
        if (sum >= 0) result |= 1 << bit;
      }
      return result;
    },
  };
}
