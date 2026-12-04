// Keep the opt-in gesture separate from general site access and server blocking settings.
export const nudgePermissions: ('scripting' | 'webNavigation')[] = ['scripting', 'webNavigation'];

/** Firefox may withhold manifest host access before the first API call.
 * This bootstrap grant does NOT request scripting/webNavigation or represent nudge consent. */
export function mayRequestSiteAccess(target: string, access: boolean | null, available: boolean) {
  return access === false && (target === 'firefox' || available);
}

export const nudgeGrantState = (permissions: readonly string[]) => {
  const count = nudgePermissions.filter((p) => permissions.includes(p)).length;
  return count === 0
    ? 'notGranted'
    : count === nudgePermissions.length
      ? 'granted'
      : 'partialGrant';
};
export const offerNudgeWithdrawal = (
  grant: ReturnType<typeof nudgeGrantState> | 'unavailable',
  localConsent: boolean,
) => grant !== 'notGranted' || localConsent;

type NudgeGrant = (typeof nudgePermissions)[number];
export async function removeNudgeGrants(
  read: () => Promise<readonly string[]>,
  remove: (permissions: NudgeGrant[]) => Promise<boolean>,
): Promise<boolean> {
  const held = await read().catch(() => null);
  if (!held) {
    // Best effort on both if the browser cannot report which one is still held.
    const removed = await Promise.all(nudgePermissions.map((p) => remove([p])));
    return removed.every(Boolean);
  }
  const permissions = nudgePermissions.filter((p) => held.includes(p));
  return !permissions.length || remove(permissions);
}

type PreferencePort = {
  request: () => Promise<boolean>;
  remove: () => Promise<boolean>;
  setPreference: (enabled: boolean) => Promise<boolean>;
};

export async function enableNudge(port: PreferencePort): Promise<boolean> {
  if (!(await port.request())) return false;
  let saved = false;
  try {
    saved = await port.setPreference(true);
    return saved;
  } finally {
    if (!saved) await port.remove();
  }
}

export async function disableNudge(port: Omit<PreferencePort, 'request'>): Promise<boolean> {
  let saved = false;
  let removed = false;
  try {
    saved = await port.setPreference(false);
  } finally {
    removed = await port.remove();
  }
  return saved && removed;
}
