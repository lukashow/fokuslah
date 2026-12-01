import { auditLogs, mediaAssets, presets, type Database } from '@fokuslah/db';
import type { AuditDetails } from '@fokuslah/schemas';

export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];
export type PresetRow = typeof presets.$inferSelect;
export type MediaRow = typeof mediaAssets.$inferSelect;
type Projection = NonNullable<AuditDetails['after']>;
type Action =
  | 'ADMIN_PRESET_CREATE'
  | 'ADMIN_PRESET_UPDATE'
  | 'ADMIN_PRESET_DELETE'
  | 'ADMIN_MEDIA_CREATE'
  | 'ADMIN_MEDIA_UPDATE';

export function presetFields(row: PresetRow): Projection {
  return {
    kind: row.kind,
    category: row.category,
    itemCount: row.items.length,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
  };
}

export function mediaFields(row: MediaRow): Projection {
  return { kind: row.kind, source: row.source, isActive: row.isActive, sortOrder: row.sortOrder };
}

export async function auditCatalog(
  tx: Transaction,
  actor: string,
  action: Action,
  entityId: string,
  before: Projection | null,
  after: Projection | null,
) {
  // Never put titles, package names, domains, media URLs or request bodies in audit details.
  const delta = (value: Projection, other: Projection) =>
    Object.fromEntries(
      Object.entries(value).filter(([key, field]) => field !== other[key as keyof Projection]),
    );
  const details: AuditDetails =
    before && after
      ? { before: delta(before, after), after: delta(after, before) }
      : { before, after };
  await tx
    .insert(auditLogs)
    .values({
      userId: actor,
      actorRole: 'ADMIN',
      action,
      entity: action.startsWith('ADMIN_PRESET_') ? 'Preset' : 'MediaAsset',
      entityId,
      details,
    });
}
