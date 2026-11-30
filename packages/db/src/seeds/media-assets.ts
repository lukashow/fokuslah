import type { mediaAssets } from '../schema/tools';

// Stable catalog identity: independent of admin edits to the title or sort order.
export const mediaAssetSeeds: (typeof mediaAssets.$inferInsert)[] = [
  {
    id: 'c2036e2d-6ff4-4b94-a680-0982c085332c',
    kind: 'BACKGROUND_IMAGE',
    source: 'STATIC',
    title: 'Quiet horizon',
    url: '/media/backgrounds/quiet-horizon.svg',
    license: 'CC0-1.0',
    sortOrder: 0,
  },
];
