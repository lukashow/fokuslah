import { CONSENT_TYPES } from '@fokuslah/shared';
import { z } from 'zod';

export const ConsentTypeParamSchema = z.object({
  type: z.enum(CONSENT_TYPES),
});

/** `POST /users/me/consents` (FR-USR-08); the server stamps the version. */
export const ConsentSchema = z.object({
  type: z.enum(CONSENT_TYPES),
});

export type ConsentInput = z.infer<typeof ConsentSchema>;
