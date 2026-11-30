import { z } from 'zod';

/**
 * ISO-8601 UTC instant. Accepts a `Date` from the database and serializes it
 * to `YYYY-MM-DDTHH:mm:ss.sssZ` in responses (architecture/api.md §5).
 */
export function isoDateTime() {
  return z.codec(z.date(), z.iso.datetime(), {
    decode: (date) => date.toISOString(),
    encode: (value) => new Date(value),
  });
}

export const IsoDateTimeSchema = isoDateTime();
