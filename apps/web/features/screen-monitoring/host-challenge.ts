import { LOCALES } from '@fokuslah/shared';
export function isChallengeRoute(sessionId?: string) {
  return (
    !location.hash &&
    LOCALES.some(
      (locale) =>
        location.pathname === '/' + locale + (sessionId ? '/focus/session/' + sessionId : '/focus'),
    )
  );
}

/** Opaque one-time host challenge. A fragment is not sent in HTTP or Referer. Never overwrite
 * somebody else's fragment or accept a page's existing token as proof of readiness. */
export function exposeHostChallenge(
  challenge: string,
  sessionId?: string,
): (() => void) | undefined {
  const url = new URL(location.href);
  if (!isChallengeRoute(sessionId)) return;
  const path = url.pathname + url.search;
  const hash = '#fk-screen=' + challenge;
  history.replaceState(history.state, '', path + hash);
  return () => {
    if (location.pathname + location.search === path && location.hash === hash)
      history.replaceState(history.state, '', path);
  };
}
