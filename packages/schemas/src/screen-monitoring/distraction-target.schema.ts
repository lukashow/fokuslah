import {
  DISTRACTION_APP_NAME_MAX,
  DISTRACTION_CATEGORIES,
  DISTRACTION_TARGET_MAX,
  DISTRACTION_TARGET_TYPES,
  normalizeRegistrableDomain,
} from '@fokuslah/shared';
import { z } from 'zod';
import { isoDateTime } from '../common/iso-datetime';

const category = z.enum(DISTRACTION_CATEGORIES);
const type = z.enum(DISTRACTION_TARGET_TYPES);
export const DistractionTargetSchema = z.object({
  id: z.uuid(),
  type,
  value: z.string(),
  category,
  presetId: z.uuid().nullable(),
  blockInFocusMode: z.boolean(),
  blockUntilDailyGoal: z.boolean(),
  createdAt: isoDateTime(),
  updatedAt: isoDateTime(),
});
export const DistractionTargetListSchema = z.array(DistractionTargetSchema);
const flags = {
  blockInFocusMode: z.boolean().optional(),
  blockUntilDailyGoal: z.boolean().optional(),
};
export const CreateDistractionTargetSchema = z
  .strictObject({ type, value: z.string().trim().min(1), category, ...flags })
  .refine(
    (v) =>
      v.type === 'APP_NAME'
        ? v.value.length <= DISTRACTION_APP_NAME_MAX
        : normalizeRegistrableDomain(v.value) !== null,
    { path: ['value'], message: 'Invalid distraction target' },
  );
/** Bulk add used by onboarding "select all"; duplicates are skipped, not rejected. */
export const CreateDistractionTargetsSchema = z.strictObject({
  targets: z.array(CreateDistractionTargetSchema).min(1).max(DISTRACTION_TARGET_MAX),
});
export const UpdateDistractionTargetSchema = z
  .strictObject({ category: category.optional(), ...flags })
  .refine((v) => Object.keys(v).length > 0);
export const FromPresetSchema = z.strictObject({ presetId: z.uuid() });
export type DistractionTarget = z.output<typeof DistractionTargetSchema>;
export type CreateDistractionTargetInput = z.output<typeof CreateDistractionTargetSchema>;
export type CreateDistractionTargetsInput = z.output<typeof CreateDistractionTargetsSchema>;
export type UpdateDistractionTargetInput = z.output<typeof UpdateDistractionTargetSchema>;
export type FromPresetInput = z.output<typeof FromPresetSchema>;
