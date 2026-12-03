import { AppException } from '../../common/errors/app.exception';
import { SCREEN_MAX_BYTES, SCREEN_LEGACY_API_MAX_EDGE_PX } from '@fokuslah/shared';

export interface ScreenFile {
  mimetype: string;
  buffer: Buffer;
}
/** Check the JPEG marker structure rather than trusting MIME or the filename. Strip APP/COM metadata (including EXIF, GPS, ICC and thumbnails) in-place and reject trailing payloads. */
export function checkedImage(file?: ScreenFile): Buffer {
  const invalid = (): never => {
    throw new AppException('SCREEN_IMAGE_INVALID');
  };
  if (!file || file.mimetype !== 'image/jpeg') return invalid();
  const b = file.buffer;
  if (
    !Buffer.isBuffer(b) ||
    b.length < 4 ||
    b.length > SCREEN_MAX_BYTES ||
    b.readUInt16BE(0) !== 0xffd8
  )
    return invalid();
  let keptFrom = 0,
    written = 0;
  let p = 2,
    dimensions = false,
    scan = false,
    inScan = false;
  while (p < b.length) {
    if (inScan) {
      p = b.indexOf(0xff, p);
      if (p < 0) return invalid();
    }
    const markerStart = p;
    if (b[p++] !== 0xff) return invalid();
    while (b[p] === 0xff) p++;
    const marker = b[p++];
    if (marker === undefined) return invalid();
    if (inScan && (marker === 0 || (marker >= 0xd0 && marker <= 0xd7))) continue;
    inScan = false;
    if (marker === 0xd9) {
      if (!scan || p !== b.length) return invalid();
      if (!keptFrom) return b;
      b.copyWithin(written, keptFrom, p);
      written += p - keptFrom;
      b.fill(0, written);
      return b.subarray(0, written);
    }
    if (p + 2 > b.length) return invalid();
    const len = b.readUInt16BE(p),
      end = p + len;
    if (len < 2 || end > b.length) return invalid();
    if ((marker >= 0xe0 && marker <= 0xef) || marker === 0xfe) {
      // Copy only the preceding retained range. Never copy metadata into a second buffer.
      b.copyWithin(written, keptFrom, markerStart);
      written += markerStart - keptFrom;
      keptFrom = end;
    } else if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      if (dimensions || len < 11) return invalid();
      const h = b.readUInt16BE(p + 3),
        w = b.readUInt16BE(p + 5);
      if (!w || !h || Math.max(w, h) > SCREEN_LEGACY_API_MAX_EDGE_PX) return invalid();
      dimensions = true;
    } else if (marker === 0xda) {
      if (!dimensions || len < 8) return invalid();
      scan = true;
      inScan = true;
    } else if (![0xdb, 0xc4, 0xdd].includes(marker)) return invalid();
    p = end;
  }
  return invalid();
}
