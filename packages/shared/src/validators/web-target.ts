import { parse } from 'tldts';

/** FR-SCR-07 / FR-ADM-02. No network: WHATWG URL performs IDNA conversion;
 * tldts supplies the bundled wildcard, exception and private suffix rules.
 */
export function normalizeRegistrableDomain(raw: string): string | null {
  const value = raw.trim();
  if (!value || /[\s\\]/u.test(value) || /^[/?#]/.test(value)) return null;
  const source = /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : 'https://' + value;
  if (!/^https?:\/\/[^/?#]+(?:[/?#]|$)/i.test(source)) return null;
  try {
    const url = new URL(source);
    if (url.username || url.password || source.split('://')[1]?.split(/[/?#]/)[0]?.includes('@'))
      return null;
    const hostname = url.hostname.replace(/\.$/, '');
    // The URL parser accepts empty labels and underscores; the PSL classifies
    // suffixes but does not enforce DNS host syntax when extraction is disabled.
    if (
      hostname.length > 253 ||
      !hostname.split('.').every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))
    )
      return null;
    const result = parse(hostname, {
      allowPrivateDomains: true,
      validateHostname: true,
      extractHostname: false,
    });
    return !result.isIp && (result.isIcann || result.isPrivate) ? result.domain : null;
  } catch {
    return null;
  }
}

/** BR-TLS-06: accept an existing id or an explicit supported URL; never fetch it. */
export function normalizeYoutubeVideoId(raw: string): string | null {
  const value = raw.trim();
  const id = /^[A-Za-z0-9_-]{11}$/;
  if (id.test(value)) return value;
  if (!/^https?:\/\/[^/\s?#]+\//i.test(value) || /[\s\\]/u.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.port) return null;
    let video: string | null = null;
    if (url.hostname === 'youtu.be') video = url.pathname.slice(1);
    else if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)) {
      if (url.pathname === '/watch' && url.searchParams.getAll('v').length === 1)
        video = url.searchParams.get('v');
      else video = /^\/(?:shorts|embed)\/([^/]+)$/.exec(url.pathname)?.[1] ?? null;
    }
    return video !== null && id.test(video) ? video : null;
  } catch {
    return null;
  }
}
