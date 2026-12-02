// Keep the opt-in gesture separate from general site access and server blocking settings.
export const nudgePermissions: ('scripting' | 'webNavigation')[] = ['scripting', 'webNavigation'];

/** Firefox may withhold manifest host access before the first API call.
 * This bootstrap grant does NOT request scripting/webNavigation or represent nudge consent. */
export function mayRequestSiteAccess(target: string, access: boolean | null, available: boolean) {
  return access === false && (target === 'firefox' || available);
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

export async function disableNudge(port: PreferencePort): Promise<boolean> {
  try {
    return await port.setPreference(false);
  } finally {
    await port.remove();
  }
}
