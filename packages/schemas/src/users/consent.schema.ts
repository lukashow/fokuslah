import { CONSENT_TYPES } from '@fokuslah/shared';
import { z } from 'zod';

export const ConsentTypeParamSchema = z.object({
  type: z.enum(CONSENT_TYPES),
});

/** `POST /users/me/consents` (FR-USR-08). */
export const ConsentSchema = z.object({
  type: z.enum(CONSENT_TYPES),
  consentVersion: z.string().min(1),
});

export type ConsentInput = z.infer<typeof ConsentSchema>;
