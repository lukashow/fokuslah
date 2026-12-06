import { z } from 'zod';
import { EXTENSION_LOGIN_TOKEN_LENGTH } from '@fokuslah/shared';

export const ExtensionLoginTokenResponseSchema = z.object({
  token: z.string().length(EXTENSION_LOGIN_TOKEN_LENGTH),
  expiresAt: z.string().datetime(),
});
export type ExtensionLoginTokenResponse = z.infer<typeof ExtensionLoginTokenResponseSchema>;
