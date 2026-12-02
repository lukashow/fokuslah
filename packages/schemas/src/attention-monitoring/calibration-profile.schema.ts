import {
  CALIBRATION_PROFILE_MAX,
  HAND_SOURCES,
  MONITORING_COMPONENTS,
  MONITORING_ENGINE_VERSION,
} from '@fokuslah/shared';
import { z } from 'zod';
import { isoDateTime } from '../common/iso-datetime';
import {
  CalibrationGazeBoundsSchema,
  CalibrationHandSamplesSchema,
  CalibrationHeadBoundsSchema,
} from '../focus-sessions/storage.schema';

const profileName = z.string().trim().min(1).max(50);

/** POST /calibration-profiles */
export const CreateCalibrationProfileSchema = z
  .strictObject({
    name: profileName,
    cameraSource: z.enum(HAND_SOURCES),
    deviceLabel: z.string().trim().min(1).max(100).nullish(),
    algorithmVersion: z.literal(MONITORING_ENGINE_VERSION),
    components: z.array(z.enum(MONITORING_COMPONENTS)).nonempty(),
    headBounds: CalibrationHeadBoundsSchema.nullish(),
    gazeBounds: CalibrationGazeBoundsSchema.nullish(),
    handSamples: CalibrationHandSamplesSchema.nullish(),
    isDefault: z.boolean().optional(),
  })
  .refine(
    (d) =>
      d.cameraSource !== 'WEBCAM' || !d.components.includes('HAND'),
    'WEBCAM profiles cannot include HAND',
  )
  .refine(
    (d) =>
      d.cameraSource !== 'PHONE_CAMERA' ||
      (d.components.length === 1 && d.components[0] === 'HAND'),
    'PHONE_CAMERA profiles must have exactly [HAND]',
  );

export type CreateCalibrationProfile = z.infer<typeof CreateCalibrationProfileSchema>;

/** PATCH /calibration-profiles/:id — cameraSource is immutable. */
export const UpdateCalibrationProfileSchema = z.strictObject({
  name: profileName.optional(),
  deviceLabel: z.string().trim().min(1).max(100).nullish(),
  components: z.array(z.enum(MONITORING_COMPONENTS)).nonempty().optional(),
  headBounds: CalibrationHeadBoundsSchema.nullish(),
  gazeBounds: CalibrationGazeBoundsSchema.nullish(),
  handSamples: CalibrationHandSamplesSchema.nullish(),
  isDefault: z.boolean().optional(),
  lastValidatedAt: isoDateTime().nullish(),
});

export type UpdateCalibrationProfile = z.infer<typeof UpdateCalibrationProfileSchema>;

/** Response shape for a single calibration profile. */
export const CalibrationProfileSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  cameraSource: z.enum(HAND_SOURCES),
  deviceLabel: z.string().nullable(),
  algorithmVersion: z.number().int(),
  components: z.array(z.enum(MONITORING_COMPONENTS)),
  headBounds: CalibrationHeadBoundsSchema.nullable(),
  gazeBounds: CalibrationGazeBoundsSchema.nullable(),
  handSamples: CalibrationHandSamplesSchema.nullable(),
  isDefault: z.boolean(),
  lastValidatedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type CalibrationProfile = z.infer<typeof CalibrationProfileSchema>;

/** Limit for client-side reference. */
export const CALIBRATION_PROFILE_LIMIT = CALIBRATION_PROFILE_MAX;
