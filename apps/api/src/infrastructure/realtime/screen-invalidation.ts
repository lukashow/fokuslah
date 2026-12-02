/** Redis pub/sub (not a stream or durable queue). Only opaque owner/binding
 * identifiers cross this channel; never include browsing or prompt data. */
export const SCREEN_INVALIDATIONS = 'fokuslah:screen:invalidate';
export type ScreenInvalidation =
  [owner: string, binding: string, revision: number] | [owner: string, type: 'base' | 'enrichment'];
