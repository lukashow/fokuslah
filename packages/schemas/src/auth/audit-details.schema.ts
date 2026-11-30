import { DISTRACTION_CATEGORIES, MEDIA_KINDS, MEDIA_SOURCES, PRESET_KINDS } from '@fokuslah/shared';
import { z } from 'zod';

// Explicit non-sensitive catalog fields: never accept a copy of a request or entity.
const catalogDiff = z.strictObject({
  isActive: z.boolean().optional(),
  sortOrder: z.int().optional(),
  kind: z.union([z.enum(MEDIA_KINDS), z.enum(PRESET_KINDS)]).optional(),
  source: z.enum(MEDIA_SOURCES).optional(),
  category: z.enum(DISTRACTION_CATEGORIES).nullable().optional(),
  itemCount: z.int().nonnegative().optional(),
});
export const AuditDetailsSchema = z.strictObject({
  before: catalogDiff.nullable().optional(),
  after: catalogDiff.nullable().optional(),
});
export type AuditDetails = z.infer<typeof AuditDetailsSchema>;
