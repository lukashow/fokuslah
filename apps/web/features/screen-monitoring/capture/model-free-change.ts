/** CR-0021 privacy-reviewed non-image visual change detector (ADR 0031).
 * Retains only a 32-bit ephemeral random-basis contrast mask + 4-bit coarse brightness
 * (36 bits total) per anchor; no image-like array or thumbnail survives a comparison. */
const WIDTH = 32,
  HEIGHT = 18,
  CELLS = WIDTH * HEIGHT,
  BITS = 32;
type Signature = { contrast: number; brightness: number };
function changedBits(a: number, b: number) {
  let bits = (a ^ b) >>> 0,
    count = 0;
  while (bits) {
    bits &= bits - 1;
    count++;
  }
  return count;
}
const moved = (a: Signature, b: Signature) =>
  changedBits(a.contrast, b.contrast) >= 4 || Math.abs(a.brightness - b.brightness) >= 2;
const settled = (a: Signature, b: Signature) =>
  changedBits(a.contrast, b.contrast) <= 1 && Math.abs(a.brightness - b.brightness) <= 1;

/** Random contrasts are scoped to this generation. No output for persistence or reuse. */
export class ModelFreeChange {
  private readonly indices: Uint16Array;
  private anchor?: Signature;
  private pending?: { view: Signature; since: number };
  private expiresAt = -Infinity;
  constructor(
    indices = crypto.getRandomValues(new Uint16Array(BITS * 8)),
    private readonly onAnchor?: (ttl: number) => void,
  ) {
    if (indices.length !== BITS * 8) throw new Error('Invalid contrast basis');
    this.indices = indices;
  }
  observe(rgba: Uint8ClampedArray, now: number): boolean {
    if (rgba.length !== CELLS * 4 || !Number.isFinite(now)) throw new Error('Invalid probe');
    const lum = (cell: number) => {
      const i = (cell % CELLS) * 4;
      return (54 * rgba[i] + 183 * rgba[i + 1] + 19 * rgba[i + 2]) >>> 8;
    };
    let total = 0,
      contrast = 0;
    for (let i = 0; i < CELLS; i++) total += lum(i);
    for (let bit = 0; bit < BITS; bit++) {
      let sum = 0;
      for (let j = 0; j < 8; j += 2) {
        sum += lum(this.indices[bit * 8 + j]) - lum(this.indices[bit * 8 + j + 1]);
      }
      if (sum > 12) contrast |= 1 << bit;
    }
    const view = { contrast: contrast >>> 0, brightness: Math.floor(total / (CELLS * 16)) };
    if (now >= this.expiresAt) this.purge();
    if (!this.anchor) this.setAnchor(view, now);
    if (!this.anchor || !moved(this.anchor, view)) {
      this.pending = undefined;
      return false;
    }
    if (!this.pending || !settled(this.pending.view, view)) {
      this.pending = { view, since: now };
      return false;
    }
    if (now - this.pending.since < 2000) return false;
    this.setAnchor(view, now);
    this.pending = undefined;
    return true;
  }
  private setAnchor(view: Signature, now: number) {
    this.anchor = view;
    const ttl = 60_000;
    this.expiresAt = now + ttl;
    this.onAnchor?.(ttl);
  }
  purge() {
    this.expiresAt = -Infinity;
    this.anchor = undefined;
    this.pending = undefined;
  }
}
