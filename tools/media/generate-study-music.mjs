import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Original MIDI-like arrangements rendered with synthesized instruments only.
const tracks = [
  ['Quiet Keys', 72, 48, 'piano', 0],
  ['Rain on Paper', 66, 53, 'piano', 1],
  ['First Light', 78, 50, 'piano', 2],
  ['Library Window', 69, 55, 'piano', 3],
  ['Soft Margins', 74, 57, 'piano', 4],
  ['Coffee After Rain', 84, 48, 'chill', 5],
  ['Midnight Notes', 80, 52, 'chill', 6],
  ['Slow Metro', 86, 53, 'chill', 7],
  ['Lavender Desk', 82, 55, 'chill', 8],
  ['Late Checkout', 88, 50, 'chill', 9],
  ['Blue Hour', 70, 49, 'ambient', 10],
  ['Cloud Pages', 68, 52, 'ambient', 11],
  ['Still Water', 73, 54, 'ambient', 12],
  ['Warm Windows', 76, 51, 'ambient', 13],
  ['Distant Lamps', 71, 56, 'ambient', 14],
];
const progressions = [
  [
    [0, 4, 7, 11],
    [9, 12, 16, 19],
    [5, 9, 12, 16],
    [7, 11, 14, 17],
  ],
  [
    [0, 3, 7, 10],
    [8, 12, 15, 19],
    [3, 7, 10, 14],
    [10, 14, 17, 21],
  ],
  [
    [0, 4, 7, 11],
    [4, 7, 11, 14],
    [5, 9, 12, 16],
    [2, 5, 9, 12],
  ],
  [
    [0, 3, 7, 10],
    [5, 8, 12, 15],
    [8, 12, 15, 19],
    [7, 10, 14, 17],
  ],
  [
    [0, 4, 7, 11],
    [5, 9, 12, 16],
    [9, 12, 16, 19],
    [2, 5, 9, 12],
  ],
];
const rate = 22050;
const tau = 2 * Math.PI;
const root = fileURLToPath(new URL('../../', import.meta.url));
const media = join(root, 'apps/web/public/media/music/study');
const sources = join(root, 'apps/web/media-sources.json');
const encoder = process.argv[2] ?? 'lame';
const scratch = mkdtempSync(join(tmpdir(), 'fokuslah-study-'));
const catalog = JSON.parse(readFileSync(sources, 'utf8'));
let random = 1;
function rnd() {
  random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
  return random / 4294967296;
}
function keys(out, start, duration, midi, amp, pan, mellow = false) {
  const offset = Math.round(rate * start);
  const stop = Math.min(out[0].length - offset, Math.round(rate * duration));
  const phase = (tau * 440 * 2 ** ((midi - 69) / 12)) / rate;
  const left = Math.sqrt(1 - pan) * amp;
  const right = Math.sqrt(pan) * amp;
  const decay = mellow ? 1.9 : 2.7;
  for (let n = 0; n < stop; n++) {
    const t = n / rate;
    const x = n * phase;
    const env = Math.min(t / 0.014, 1) * Math.exp(-t * decay) * Math.min((stop - n) / 1300, 1);
    const v =
      env *
      (Math.sin(x) +
        0.23 * Math.exp(-t * 2.4) * Math.sin(x * 2.002) +
        0.08 * Math.exp(-t * 4.1) * Math.sin(x * 3.01) +
        0.04 * Math.sin(x * 1.004));
    out[0][offset + n] += v * left;
    out[1][offset + n] += v * right;
  }
}
function pad(out, start, duration, midi, amp) {
  const offset = Math.round(rate * start);
  const stop = Math.min(out[0].length - offset, Math.round(rate * duration));
  const phase = (tau * 440 * 2 ** ((midi - 69) / 12)) / rate;
  for (let n = 0; n < stop; n++) {
    const x = n * phase;
    const env = Math.min(n / 16000, 1, (stop - n) / 16000) * amp;
    out[0][offset + n] += env * (Math.sin(x) + 0.26 * Math.sin(x * 1.002));
    out[1][offset + n] += env * (Math.sin(x) + 0.26 * Math.sin(x * 0.998));
  }
}
function drum(out, start, kick, volume) {
  const offset = Math.round(rate * start);
  const stop = Math.min(out[0].length - offset, Math.round(rate * (kick ? 0.26 : 0.11)));
  let prev = 0;
  for (let n = 0; n < stop; n++) {
    const t = n / rate;
    const noise = 2 * rnd() - 1;
    const v =
      volume *
      Math.exp(-t * (kick ? 18 : 38)) *
      (kick ? Math.sin(tau * (43 * t + 2.2 * (1 - Math.exp(-t * 16)))) : (noise - prev) * 0.5);
    prev = noise;
    out[0][offset + n] += v;
    out[1][offset + n] += v;
  }
}
function wave(out) {
  const size = out[0].length;
  const b = Buffer.alloc(44 + size * 4);
  b.write('RIFF', 0);
  b.writeUInt32LE(b.length - 8, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(2, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 4, 28);
  b.writeUInt16LE(4, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(size * 4, 40);
  let peak = 0;
  for (let i = 0; i < size; i++) peak = Math.max(peak, Math.abs(out[0][i]), Math.abs(out[1][i]));
  for (let i = 0; i < size; i++) {
    const fade = Math.min(i / (rate * 0.65), (size - i - 1) / (rate * 2.1), 1);
    for (let channel = 0; channel < 2; channel++) {
      const v = (out[channel][i] * fade * 0.66) / peak;
      b.writeInt16LE(Math.round(v * 32767), 44 + i * 4 + 2 * channel);
    }
  }
  return b;
}
function trackId(slug) {
  const hex = createHash('sha256')
    .update('fokuslah-study-music:' + slug)
    .digest('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    '4' + hex.slice(13, 16),
    '8' + hex.slice(17, 20),
    hex.slice(20, 32),
  ].join('-');
}
try {
  mkdirSync(media, { recursive: true });
  for (const [title, bpm, tonic, style, variant] of tracks) {
    random = variant + 193;
    const beat = 60 / bpm;
    const bars = 20;
    const length = Math.ceil((bars * 4 * beat + 2) * rate);
    const out = [new Float32Array(length), new Float32Array(length)];
    const chords = progressions[variant % progressions.length];
    const pattern = [
      [0, 2, 1, 3, 2, 1, 3, 1],
      [0, 1, 2, 3, 1, 2, 0, 2],
      [1, 2, 0, 3, 2, 3, 1, 2],
    ][variant % 3];
    for (let bar = 0; bar < bars; bar++) {
      const chord = chords[bar % 4];
      const start = bar * beat * 4 + 0.14;
      const mellow = style !== 'piano';
      const piano = style === 'piano';
      const closing = bar === bars - 1;
      for (const pos of closing ? [0] : [0, piano ? 2.5 : 2]) {
        keys(out, start + pos * beat, 2.4, tonic + chord[0] - 12, 0.28, 0.48, true);
      }
      if (style === 'ambient')
        for (const note of chord.slice(1)) {
          pad(out, start, 4.15 * beat, tonic + note, 0.035);
        }
      for (let note = 0; note < (closing ? 4 : piano ? 8 : 6); note++) {
        const when = start + note * beat * (piano ? 0.5 : 0.65) + (rnd() - 0.5) * 0.024;
        const midi = tonic + chord[pattern[(note + (bar % 2)) % 8]];
        const pan = 0.34 + (note % 3) * 0.14;
        keys(out, when, mellow ? 2.45 : 1.75, midi, 0.17 + rnd() * 0.05, pan, mellow);
        keys(out, when + 0.17, 1.35, midi, 0.03, 1 - pan, true);
      }
      if (bar % 4 !== 0 && !closing) {
        const melody = [chord[(bar + variant) % 4], chord[(bar + variant + 2) % 4]];
        for (let n = 0; n < 2; n++)
          keys(
            out,
            start + (n ? 2.75 : 0.75) * beat,
            2.2,
            tonic + 12 + melody[n],
            0.13,
            0.54 + n * 0.09,
            mellow,
          );
      }
      if (style === 'chill' && bar > 0 && !closing) {
        drum(out, start, true, 0.19);
        drum(out, start + beat * 2.5, true, 0.12);
        for (const step of [1, 1.55, 3, 3.55])
          drum(out, start + beat * step, false, step % 1 ? 0.026 : 0.065);
      }
    }
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const wav = join(scratch, 'track.wav');
    const output = join(media, slug + '.mp3');
    writeFileSync(wav, wave(out));
    const result = spawnSync(encoder, ['--silent', '-b', '64', wav, output], { stdio: 'inherit' });
    if (result.error || result.status !== 0)
      throw new Error('LAME encoding failed: ' + title, { cause: result.error });
    const url = '/media/music/study/' + slug + '.mp3';
    if (!catalog.assets.some((asset) => asset.url === url)) {
      catalog.assets.push({
        id: trackId(slug),
        kind: 'MUSIC',
        url,
        title,
        license: 'Royalty-free original audio',
        attribution: 'Fokuslah · original synthesized arrangement',
        sortOrder: 30 + variant,
      });
    }
    console.log(title + ' — ' + Math.round(length / rate) + 's');
  }
  writeFileSync(sources, JSON.stringify(catalog, null, 2) + '\n');
} finally {
  rmSync(scratch, { recursive: true });
}
