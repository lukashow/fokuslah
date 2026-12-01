import { z } from 'zod';

/**
 * `POST /auth/refresh`; web clients send the cookie instead (FR-AUTH-08), so
 * the body itself is optional — an empty or missing body parses to `{}`.
 */
export const RefreshTokenSchema = z
  .object({
    refreshToken: z.string().min(1).optional(),
  })
  .default({});

export type RefreshTokenInput = z.infer<typeof RefreshTokenSchema>;
