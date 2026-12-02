import type { Area } from '../api';
const key = 'fokuslah.nudge-preference';

/** Browser grants belong to an installation, consent to an owner; neither proves server availability. */
export function createNudgeConsent(local: Area, now: () => number) {
  let preferenceOwner: string | null = null;
  let authority: { owner: string; until: number; version: number } | null = null;
  const available = (owner: string | null) =>
    !!(owner && authority?.owner === owner && authority.until > now());
  async function disable() {
    preferenceOwner = null;
    await local.remove(key);
  }
  return {
    available,
    enabled: (owner: string | null) => available(owner) && preferenceOwner === owner,
    observed(owner: string, version: number, validUntil: string) {
      if (authority?.owner !== owner || version >= authority.version)
        authority = { owner, version, until: Date.parse(validUntil) };
    },
    unavailable() {
      authority = null;
    },
    disable,
    async reset() {
      authority = null;
      await disable();
    },
    async restore(owner: string | null, grants: boolean) {
      preferenceOwner = null;
      const pref = (await local.get(key))[key];
      if (
        owner &&
        grants &&
        pref &&
        typeof pref === 'object' &&
        'enabled' in pref &&
        pref.enabled === true &&
        'owner' in pref &&
        pref.owner === owner
      )
        preferenceOwner = owner;
      else await disable();
    },
    async enable(owner: string | null, grants: boolean) {
      if (!owner || !available(owner) || !grants) return false;
      await local.set({ [key]: { owner, enabled: true } });
      preferenceOwner = owner;
      return true;
    },
  };
}
