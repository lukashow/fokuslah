import type { IconName } from '@fokuslah/ui';

type WebsiteLabel = { name: string; icon?: IconName };

// Brand names are display-only. The normalized domain remains the saved rule.
const sites = new Map<string, WebsiteLabel>([
  ['facebook.com', { name: 'Facebook', icon: 'brand-facebook' }],
  ['instagram.com', { name: 'Instagram', icon: 'brand-instagram' }],
  ['tiktok.com', { name: 'TikTok', icon: 'brand-tiktok' }],
  ['reddit.com', { name: 'Reddit', icon: 'brand-reddit' }],
  ['x.com', { name: 'X', icon: 'brand-x' }],
  ['youtube.com', { name: 'YouTube', icon: 'brand-youtube' }],
  ['netflix.com', { name: 'Netflix', icon: 'player-play' }],
  ['twitch.tv', { name: 'Twitch', icon: 'brand-twitch' }],
  ['disneyplus.com', { name: 'Disney+', icon: 'player-play' }],
  ['primevideo.com', { name: 'Prime Video', icon: 'player-play' }],
  ['steampowered.com', { name: 'Steam', icon: 'brand-steam' }],
  ['steamcommunity.com', { name: 'Steam Community', icon: 'brand-steam' }],
  ['roblox.com', { name: 'Roblox', icon: 'puzzle' }],
  ['epicgames.com', { name: 'Epic Games', icon: 'puzzle' }],
  ['chess.com', { name: 'Chess', icon: 'puzzle' }],
  ['bbc.com', { name: 'BBC' }],
  ['cnn.com', { name: 'CNN' }],
  ['reuters.com', { name: 'Reuters' }],
  ['theguardian.com', { name: 'The Guardian' }],
  ['nytimes.com', { name: 'The New York Times' }],
  ['shopee.com.my', { name: 'Shopee' }],
  ['lazada.com.my', { name: 'Lazada' }],
  ['amazon.com', { name: 'Amazon' }],
  ['ebay.com', { name: 'eBay' }],
  ['aliexpress.com', { name: 'AliExpress' }],
]);

export function onboardingWebsiteLabel(domain: string): { name: string; icon: IconName } {
  const site = sites.get(domain);
  const stem = domain.split('.')[0] ?? domain;
  return {
    name:
      site?.name ??
      stem.replace(
        /(^|-)([a-z])/g,
        (_, boundary: string, letter: string) => (boundary ? ' ' : '') + letter.toUpperCase(),
      ),
    icon: site?.icon ?? 'world',
  };
}
