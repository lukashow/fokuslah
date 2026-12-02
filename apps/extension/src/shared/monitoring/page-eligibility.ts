import { normalizeRegistrableDomain } from '@fokuslah/shared';

export interface TabObservation {
  id?: number;
  windowId?: number;
  active?: boolean;
  discarded?: boolean;
  incognito?: boolean;
  status?: string;
  pendingUrl?: string;
  url?: string;
}
export interface FocusedWindow {
  id?: number;
  focused?: boolean;
  incognito?: boolean;
}
export type PageAssessment =
  { privacy: 'UNKNOWN' | 'EXCLUDED' } | { privacy: 'ELIGIBLE'; domain: string | null };
const unknown = { privacy: 'UNKNOWN' } as const;
const excluded = { privacy: 'EXCLUDED' } as const;
const uuid = '[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
const hostPath = new RegExp('^/(?:en|ms|zh-CN)/focus(?:/session/' + uuid + ')?$');
const proof = /^#fk-screen=([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/;
const sensitive =
  /(?:^|[./_-])(?:login|log-in|signin|sign-in|signon|sso|oauth|auth|password|passkeys?|recovery|accounts?|bank(?:ing)?|wallet|checkout|payments?|billing|vault)(?=$|[./_-])/i;
function live(tab: TabObservation, win: FocusedWindow | null) {
  return !!(
    win?.focused === true &&
    win.incognito === false &&
    win.id !== undefined &&
    tab.windowId === win.id &&
    tab.id !== undefined &&
    tab.active === true &&
    tab.discarded === false &&
    tab.incognito === false &&
    tab.status === 'complete' &&
    !tab.pendingUrl
  );
}
function focusUrl(raw: string, origin: string) {
  try {
    const url = new URL(raw);
    return url.origin === origin &&
      !url.search &&
      !url.username &&
      !url.password &&
      hostPath.test(url.pathname) &&
      raw === url.href
      ? url
      : null;
  } catch {
    return null;
  }
}
export function isFocusHost(raw: string, origin: string) {
  const url = focusUrl(raw, origin);
  return !!url && (!url.hash || proof.test(url.hash));
}
/** A capability is read solely from a verified first-party top-level tab, never page IPC. */
export function hostChallenge(tab: TabObservation, win: FocusedWindow | null, origin: string) {
  if (!tab.url || !live(tab, win)) return null;
  return focusUrl(tab.url, origin)?.hash.match(proof)?.[1] ?? null;
}
/** Authentication only proves the companion identity. A missing private-window result, stale
 * active tab or unknown site safety must not be interpreted as evidence of an ordinary page. */
export function assessActivePage(
  tab: TabObservation,
  win: FocusedWindow | null,
  origin: string,
  isPrivate: (domain: string) => boolean | undefined,
  knownOrdinary: (raw: string) => boolean,
): PageAssessment {
  if (tab.incognito === true || win?.incognito === true) return excluded;
  if (!tab.url || !live(tab, win)) return unknown;
  try {
    const url = new URL(tab.url);
    const focus = focusUrl(tab.url, origin);
    const host = !!focus && (!focus.hash || proof.test(focus.hash));
    if (
      (!host && url.protocol !== 'https:') ||
      url.username ||
      url.password ||
      sensitive.test(url.hostname + '/' + url.pathname)
    )
      return excluded;
    const domain = normalizeRegistrableDomain(url.hostname);
    const userPrivate = isPrivate(domain ?? url.hostname);
    if (userPrivate === true) return excluded;
    if (userPrivate !== false || (!host && (!domain || !knownOrdinary(tab.url)))) return unknown;
    return { privacy: 'ELIGIBLE', domain };
  } catch {
    return unknown;
  }
}
