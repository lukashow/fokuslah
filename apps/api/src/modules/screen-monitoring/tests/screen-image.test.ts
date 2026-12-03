import { describe, expect, it } from 'vitest';
import { checkedImage } from '../screen-image';
import { syntheticJpeg } from '../../../../tests/fixtures/screen-check';

describe('PRV-02 JPEG boundary', () => {
  const parse = (buffer: Buffer) => checkedImage({ mimetype: 'image/jpeg', buffer });
  it('strips metadata and thumbnails in request memory and retains a decodable image structure', () => {
    const text = Buffer.from('secret EXIF fixture'),
      header = Buffer.alloc(4);
    header.set([0xff, 0xe1]);
    header.writeUInt16BE(text.length + 2, 2);
    const data = Buffer.concat([
      syntheticJpeg.subarray(0, 2),
      header,
      text,
      syntheticJpeg.subarray(2),
    ]);
    const bytes = parse(data);
    expect(bytes.equals(parse(Buffer.from(syntheticJpeg)))).toBe(true);
    expect(bytes.buffer).toBe(data.buffer);
    expect(data.includes(text)).toBe(false);
  });
  it.each([960, 961, 1024])('keeps %i px legacy JPEGs admissible', (edge) => {
    const input = Buffer.from(syntheticJpeg);
    input.writeUInt16BE(edge, input.indexOf(Buffer.from([0xff, 0xc0])) + 7);
    expect(() => parse(input)).not.toThrow();
  });
  it('rejects dimension overflow, malformed lengths, truncated scans and trailing data', () => {
    const wide = Buffer.from(syntheticJpeg),
      sof = wide.indexOf(Buffer.from([0xff, 0xc0]));
    expect(sof).toBeGreaterThan(0);
    wide.writeUInt16BE(1025, sof + 7);
    for (const b of [
      wide,
      syntheticJpeg.subarray(0, -1),
      Buffer.concat([syntheticJpeg, Buffer.from('extra')]),
      Buffer.from([255, 216, 255, 225, 255, 255, 255, 217]),
    ])
      expect(() => parse(b)).toThrow('The screen image is invalid.');
  });
});
