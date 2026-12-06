type AuthWindow = Pick<Window, 'open' | 'location'>;

/** Use a full document navigation so the auth route receives its own CSP. */
export function openSignInMethod(href: string, browser: AuthWindow = window) {
  // Opening with 'noopener' returns null even on success. Open an empty document
  // instead and remove its opener before navigating to the auth route.
  const popup = browser.open('about:blank', '_blank', 'popup,width=560,height=720');
  if (!popup) {
    browser.location.assign(href);
    return;
  }
  popup.opener = null;
  popup.location.replace(href);
}
