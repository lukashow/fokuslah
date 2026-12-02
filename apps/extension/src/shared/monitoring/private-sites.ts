import { ExtensionPrivateSitesSchema } from '@fokuslah/schemas';
import type { Area } from '../api';

/** Owner-scoped explicit preferences only. Never fill this store from a tab or share. */
export function createPrivateSites(
  local: Area,
  owner: () => string | null,
  invalidate: () => void,
) {
  let state: { owner: string; revision: string; domains: Set<string> } | null = null;
  const key = (id: string) => 'fokuslah.private-sites.' + id;
  const clear = () => {
    state = null;
    invalidate();
  };
  async function read() {
    const id = owner();
    if (!id) return null;
    if (!state || state.owner !== id) {
      clear();
      const data = (await local.get(key(id)))[key(id)];
      const parsed = ExtensionPrivateSitesSchema.safeParse(data === undefined ? [] : data);
      if (owner() !== id || !parsed.success) return null;
      state = { owner: id, revision: crypto.randomUUID(), domains: new Set(parsed.data) };
    }
    return { revision: state.revision, domains: [...state.domains] };
  }
  return {
    clear,
    read,
    has: (domain: string) =>
      state && state.owner === owner() ? state.domains.has(domain) : undefined,
    async replace(revision: string, domains: string[]) {
      const id = owner();
      if (!id || !state || state.owner !== id || state.revision !== revision) return null;
      const clean = ExtensionPrivateSitesSchema.parse(domains);
      clear(); // Suppress pending work synchronously; failed writes leave eligibility unknown.
      await local.set({ [key(id)]: [...new Set(clean)] });
      if (owner() !== id) return null;
      return read();
    },
  };
}
