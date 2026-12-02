import { IdParamSchema } from '@fokuslah/schemas';

/** The promise-based storage.local API shared by Chrome MV3 and Firefox. */
export interface LocalStorageArea {
  get(key: string): Promise<Record<string, unknown>>;
  set(values: Record<string, string>): Promise<void>;
}

const key = 'installationId';
// The background context is the sole writer. Coalesce concurrent first calls there,
// but reread storage after completion so a worker restart needs no in-memory state.
const initializing = new WeakMap<LocalStorageArea, Promise<string>>();

async function initialize(local: LocalStorageArea): Promise<string> {
  const stored = (await local.get(key))[key];
  if (stored !== undefined) {
    const id = IdParamSchema.shape.id.safeParse(stored);
    if (!id.success) throw new Error('Invalid stored installation ID.');
    return id.data;
  }
  const id = crypto.randomUUID();
  // Never register an ephemeral ID: if storage fails, no API call may follow.
  await local.set({ [key]: id });
  return id;
}

export function getInstallationId(local: LocalStorageArea): Promise<string> {
  const current = initializing.get(local);
  if (current) return current;
  const pending = initialize(local).finally(() => initializing.delete(local));
  initializing.set(local, pending);
  return pending;
}
