/**
 * FR-SES-11: a minimal recovery record in `sessionStorage`. Only the owning tab
 * has it, so observers never silently take over the host role on page load.
 * Open violations join this record with the monitoring work package.
 */
const HOST_SESSION_KEY = 'fokuslah:focus-session-host';

function storage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function rememberHostSession(sessionId: string): void {
  try {
    storage()?.setItem(HOST_SESSION_KEY, sessionId);
  } catch {
    // Storage can be disabled (private mode); hosting still works for this page.
  }
}

export function forgetHostSession(sessionId: string): void {
  try {
    if (storage()?.getItem(HOST_SESSION_KEY) === sessionId) storage()?.removeItem(HOST_SESSION_KEY);
  } catch {
    // Ignore storage failures.
  }
}

export function isRememberedHost(sessionId: string): boolean {
  try {
    return storage()?.getItem(HOST_SESSION_KEY) === sessionId;
  } catch {
    return false;
  }
}
