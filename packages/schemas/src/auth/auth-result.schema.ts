import { AUTH_CLIENT_TYPES } from '@fokuslah/shared';
import { z } from 'zod';
import { isoDateTime } from '../common/iso-datetime';
import { MeSchema } from '../users/me.schema';

/** `AuthResultSchema` from auth.md §6. */
export const AuthResultSchema = z.object({
  accessToken: z.string().min(1),
  accessTokenExpiresAt: isoDateTime(),
  refreshToken: z.string().min(1).optional(),
  user: MeSchema,
});

export type AuthResult = z.infer<typeof AuthResultSchema>;

/** `GET /auth/sessions` (FR-AUTH-11). */
export const AuthSessionSchema = z.object({
  id: z.uuid(),
  clientType: z.enum(AUTH_CLIENT_TYPES),
  deviceLabel: z.string().nullable(),
  /** Raw user agent captured at login, used by clients to show a browser/OS icon. */
  userAgent: z.string().nullable(),
  lastUsedAt: isoDateTime(),
  current: z.boolean(),
});

export type AuthSession = z.infer<typeof AuthSessionSchema>;

export const AuthSessionListSchema = z.array(AuthSessionSchema);

export type AuthSessionList = z.infer<typeof AuthSessionListSchema>;
