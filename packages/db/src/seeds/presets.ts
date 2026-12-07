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
// Upgrade only rows that still contain the original seed list.
export const legacySitePresetItems = {
  'social-media': ['facebook.com', 'instagram.com'],
  'video-streaming': ['youtube.com', 'netflix.com'],
  gaming: ['twitch.tv', 'steampowered.com'],
  news: ['bbc.com', 'cnn.com'],
  shopping: ['shopee.com.my', 'lazada.com.my'],
};

// Suggestions only: copying a preset creates independent user-owned target rows.
export const presetSeeds: PresetSeed[] = [
  make(
    'DISTRACTION_SITES',
    'social-media',
    ['facebook.com', 'instagram.com', 'tiktok.com', 'reddit.com', 'x.com'],
    0,
    'SOCIAL_MEDIA',
  ),
  make(
    'DISTRACTION_SITES',
    'video-streaming',
    ['youtube.com', 'netflix.com', 'twitch.tv', 'disneyplus.com', 'primevideo.com'],
    1,
    'VIDEO_STREAMING',
  ),
  make(
    'DISTRACTION_SITES',
    'gaming',
    ['twitch.tv', 'steampowered.com', 'roblox.com', 'epicgames.com', 'chess.com'],
    2,
    'GAMING',
  ),
  make(
    'DISTRACTION_SITES',
    'news',
    ['bbc.com', 'cnn.com', 'reuters.com', 'theguardian.com', 'nytimes.com'],
    3,
    'NEWS',
  ),
  make(
    'DISTRACTION_SITES',
    'shopping',
    ['shopee.com.my', 'lazada.com.my', 'amazon.com', 'ebay.com', 'aliexpress.com'],
    4,
    'SHOPPING',
  ),
  make('DISTRACTING_APPS', 'games', ['Steam'], 5, 'GAMING'),
  make('ALLOWLIST_SITES', 'google-workspace', ['google.com'], 6),
  make('ALLOWLIST_SITES', 'chatgpt', ['chatgpt.com'], 7),
  make('ALLOWLIST_SITES', 'notion', ['notion.so'], 8),
  make('ALLOWLIST_SITES', 'learning', ['khanacademy.org', 'edx.org'], 9),
  // Reference data only: both Android kinds stay hidden while FEATURE_ENFORCEMENT is off.
  make(
    'ANDROID_ALLOWED_APPS',
    'android-allowed-apps',
    ['com.google.android.calendar', 'com.google.android.deskclock'],
    10,
  ),
  make(
    'ANDROID_SYSTEM_CRITICAL',
    'android-system-critical',
    [
      'com.android.settings',
      'com.android.systemui',
      'com.google.android.dialer',
      'com.android.phone',
      'com.google.android.apps.messaging',
      'com.android.emergency',
    ],
    11,
  ),
];
