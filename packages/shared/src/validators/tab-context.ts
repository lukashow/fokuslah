/** CR-0003: offline release-audited route projections. No URL fragment, slug,
 * video ID, repository name, document title or search term leaves this function. */
const catalog = [
  { domain: 'youtube.com', routeTemplate: '/watch', pageType: 'video', titleLabel: 'YouTube' },
  {
    domain: 'wikipedia.org',
    routeTemplate: '/wiki/:article',
    pageType: 'article',
    titleLabel: 'Wikipedia',
  },
  {
    domain: 'github.com',
    routeTemplate: '/explore',
    pageType: 'discovery',
    titleLabel: 'Explore GitHub',
  },
  {
    domain: 'stackoverflow.com',
    routeTemplate: '/questions',
    pageType: 'questions',
    titleLabel: 'Stack Overflow',
  },
  {
    domain: 'reddit.com',
    routeTemplate: '/r/popular',
    pageType: 'public-feed',
    titleLabel: 'Popular',
  },
] as const;

export interface RedactedTabContext {
  domain: string;
  routeTemplate: string;
  pageType: string;
  title?: string;
}

export function isTabContextOrigin(origin: string) {
  return /^https:\/\/(?:(?:www\.)?(?:youtube\.com|reddit\.com)|[a-z]{2,3}\.wikipedia\.org|github\.com|stackoverflow\.com)$/.test(
    origin,
  );
}

/** Only a reviewed adapter may interpret a handle. Never transmit native handle
 * strings; salt the comparison differently on every live request. */
export async function screenDocumentProof(requestId: string, origin: string, handle: string) {
  const uuid = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
  if (!uuid.test(requestId) || !uuid.test(handle) || !isTabContextOrigin(origin)) return null;
  const bytes = new TextEncoder().encode(requestId + '\n' + origin + '\n' + handle);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Candidate for redaction only. Being listed is NOT proof of document identity,
 * public visibility, consent or safety (e.g. a private or unlisted video). */
export function lookupPublicTabRoute(rawUrl: string) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' || u.port || u.username || u.password || u.hash) return null;
    const host = u.hostname;
    if (host === 'www.youtube.com' || host === 'youtube.com') {
      return u.pathname === '/watch' && /^\?v=[a-zA-Z0-9_-]{11}$/.test(u.search)
        ? catalog[0]
        : null;
    }
    if (u.search) return null;
    if (
      /^(?:[a-z]{2,3}\.)wikipedia\.org$/.test(host) &&
      /^\/wiki\/[A-Za-z0-9_()-]{1,128}$/.test(u.pathname)
    )
      return catalog[1];
    if (host === 'github.com' && u.pathname === '/explore') return catalog[2];
    if (host === 'stackoverflow.com' && u.pathname === '/questions') return catalog[3];
    if ((host === 'www.reddit.com' || host === 'reddit.com') && u.pathname === '/r/popular/')
      return catalog[4];
    return null;
  } catch {
    return null;
  }
}

/** Call only after the separate consent and per-document proof, never on a cache hit. */
export function reviewedTabContext(
  rawUrl: string,
  readTitle: () => string | undefined,
): RedactedTabContext | null {
  const route = lookupPublicTabRoute(rawUrl);
  if (!route) return null;
  const { domain, routeTemplate, pageType, titleLabel } = route;
  return {
    domain,
    routeTemplate,
    pageType,
    ...(readTitle() === titleLabel ? { title: titleLabel } : {}),
  };
}

/** Independently validate on the API; arbitrary client strings are not redaction. */
export function isReviewedTabContext(value: unknown): value is RedactedTabContext {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return (
    Object.keys(v).every((key) => ['domain', 'pageType', 'routeTemplate', 'title'].includes(key)) &&
    catalog.some(
      (r) =>
        v.domain === r.domain &&
        v.routeTemplate === r.routeTemplate &&
        v.pageType === r.pageType &&
        (!('title' in v) || v.title === r.titleLabel),
    )
  );
}
