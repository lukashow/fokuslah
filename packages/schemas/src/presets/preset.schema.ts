import {
  DISTRACTION_APP_NAME_MAX,
  DISTRACTION_CATEGORIES,
  PRESET_KINDS,
  PRESET_ITEMS_MAX,
  isAndroidPresetKind,
  normalizeRegistrableDomain,
} from '@fokuslah/shared';
import { z } from 'zod';
import { isoDateTime } from '../common/iso-datetime';
const kind = z.enum(PRESET_KINDS);
const category = z.enum(DISTRACTION_CATEGORIES).nullable();
const key = z.string().regex(/^[a-z0-9-]{3,50}$/);
const items = z.array(z.string().trim().min(1)).max(PRESET_ITEMS_MAX);
const nameKey = z.string().trim().min(1);
export const PresetSchema = z.object({
  id: z.uuid(),
  kind,
  key,
  nameKey,
  category,
  items: z.array(z.string()),
  isActive: z.boolean(),
  sortOrder: z.int32(),
  createdAt: isoDateTime(),
  updatedAt: isoDateTime(),
});
export const PresetListSchema = z.array(PresetSchema);
export const PresetListQuerySchema = z.strictObject({ kind: kind.optional() });
const mutable = {
  nameKey,
  category: category.optional(),
  items,
  isActive: z.boolean().optional(),
  sortOrder: z.int32().optional(),
};
export const CreatePresetSchema = z
  .strictObject({ kind, key, ...mutable })
  .superRefine((v, ctx) => {
    v.items.forEach((item, index) => {
      let valid: boolean;
      if (isAndroidPresetKind(v.kind)) valid = /^[a-zA-Z][\w]*(\.[a-zA-Z][\w]*)+$/.test(item);
      else if (v.kind === 'DISTRACTING_APPS') valid = item.length <= DISTRACTION_APP_NAME_MAX;
      else valid = normalizeRegistrableDomain(item) !== null;
      if (!valid)
        ctx.addIssue({
          code: 'custom',
          path: ['items', index],
          message: 'Invalid item for this preset kind',
        });
    });
  });
export const UpdatePresetSchema = z
  .strictObject(mutable)
  .partial()
  .refine((v) => Object.keys(v).length > 0);
export type Preset = z.output<typeof PresetSchema>;
export type CreatePresetInput = z.output<typeof CreatePresetSchema>;
export type UpdatePresetInput = z.output<typeof UpdatePresetSchema>;
