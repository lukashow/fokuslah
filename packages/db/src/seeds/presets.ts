import type { presets } from '../schema/presets';

type PresetSeed = Pick<
  typeof presets.$inferInsert,
  'kind' | 'key' | 'nameKey' | 'category' | 'items' | 'sortOrder'
>;
type Category = NonNullable<PresetSeed['category']>;
function make(
  kind: PresetSeed['kind'],
  key: string,
  items: string[],
  sortOrder: number,
  category?: Category,
): PresetSeed {
  return { kind, key, items, nameKey: `presets.${key}`, sortOrder, category };
}
// Suggestions only: copying a preset creates independent user-owned target rows.
export const presetSeeds: PresetSeed[] = [
  make('DISTRACTION_SITES', 'social-media', ['facebook.com', 'instagram.com'], 0, 'SOCIAL_MEDIA'),
  make(
    'DISTRACTION_SITES',
    'video-streaming',
    ['youtube.com', 'netflix.com'],
    1,
    'VIDEO_STREAMING',
  ),
  make('DISTRACTION_SITES', 'gaming', ['twitch.tv', 'steampowered.com'], 2, 'GAMING'),
  make('DISTRACTION_SITES', 'news', ['bbc.com', 'cnn.com'], 3, 'NEWS'),
  make('DISTRACTION_SITES', 'shopping', ['shopee.com.my', 'lazada.com.my'], 4, 'SHOPPING'),
  make('DISTRACTING_APPS', 'games', ['Steam'], 5, 'GAMING'),
  make('ALLOWLIST_SITES', 'google-workspace', ['google.com'], 6),
  make('ALLOWLIST_SITES', 'chatgpt', ['chatgpt.com'], 7),
  make('ALLOWLIST_SITES', 'notion', ['notion.so'], 8),
  make('ALLOWLIST_SITES', 'learning', ['khanacademy.org', 'edx.org'], 9),
];
