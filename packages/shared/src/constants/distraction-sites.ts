import type { DistractionCategory } from '../enums';

export interface DistractionSiteSuggestion {
  /** Stable preset key used by the seeded catalog row. */
  key: string;
  category: DistractionCategory;
  domains: readonly string[];
}

/**
 * Built-in website suggestions shown while the catalog is empty (for example on
 * a fresh database that has not been seeded). The catalog seed reuses this
 * list, so the onboarding fallback and the seeded presets stay identical.
 */
export const DISTRACTION_SITE_SUGGESTIONS: readonly DistractionSiteSuggestion[] = [
  {
    key: 'social-media',
    category: 'SOCIAL_MEDIA',
    domains: ['facebook.com', 'instagram.com', 'tiktok.com', 'reddit.com', 'x.com'],
  },
  {
    key: 'video-streaming',
    category: 'VIDEO_STREAMING',
    domains: ['youtube.com', 'netflix.com', 'twitch.tv', 'disneyplus.com', 'primevideo.com'],
  },
  {
    key: 'gaming',
    category: 'GAMING',
    domains: ['twitch.tv', 'steampowered.com', 'roblox.com', 'epicgames.com', 'chess.com'],
  },
  {
    key: 'news',
    category: 'NEWS',
    domains: ['bbc.com', 'cnn.com', 'reuters.com', 'theguardian.com', 'nytimes.com'],
  },
  {
    key: 'shopping',
    category: 'SHOPPING',
    domains: ['shopee.com.my', 'lazada.com.my', 'amazon.com', 'ebay.com', 'aliexpress.com'],
  },
];
