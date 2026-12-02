/** Account preference is not installation consent. Never cache a positive answer to disk, or
 * reuse it after a preferences invalidation, account/socket change, or failed refresh. */
export function createAccountNudgeAccess(
  liveOwner: () => string | null,
  read: () => Promise<boolean>,
  withdraw: () => void,
) {
  let revision = 0;
  let allowedOwner: string | null = null;
  function invalidate() {
    revision++;
    allowedOwner = null;
    withdraw();
  }
  function allowed() {
    return allowedOwner !== null && allowedOwner === liveOwner();
  }
  async function refresh() {
    const request = ++revision;
    const owner = liveOwner();
    if (!owner) {
      invalidate();
      return false;
    }
    const optedIn = await read().catch(() => false);
    if (revision !== request || owner !== liveOwner()) return false;
    if (optedIn !== true) {
      invalidate();
      return false;
    }
    allowedOwner = owner;
    return true;
  }
  return { invalidate, allowed, refresh };
}
