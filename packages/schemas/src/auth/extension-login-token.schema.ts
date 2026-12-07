import { z } from 'zod';
import { EXTENSION_LOGIN_TOKEN_LENGTH } from '@fokuslah/shared';

export const ExtensionLoginTokenResponseSchema = z.object({
  token: z.string().length(EXTENSION_LOGIN_TOKEN_LENGTH),
  generatedAt: z.string().datetime(),
});
export type ExtensionLoginTokenResponse = z.infer<typeof ExtensionLoginTokenResponseSchema>;

export const SignInTokenIssueSchema = z.strictObject({
  intent: z.enum(['GENERATE', 'REGENERATE']).optional(),
});
export type SignInTokenIssue = z.infer<typeof SignInTokenIssueSchema>;

export const SignInTokenStatusSchema = z.object({ configured: z.boolean() });
export type SignInTokenStatus = z.infer<typeof SignInTokenStatusSchema>;
