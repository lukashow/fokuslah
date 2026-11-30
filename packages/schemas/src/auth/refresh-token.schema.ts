import { z } from 'zod';

/** `POST /auth/refresh`; web clients send the cookie instead (FR-AUTH-08). */
export const RefreshTokenSchema = z.object({
  refreshToken: z.string().min(1).optional(),
});

export type RefreshTokenInput = z.infer<typeof RefreshTokenSchema>;
