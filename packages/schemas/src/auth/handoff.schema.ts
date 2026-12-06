import { z } from 'zod';

const pkceValue = z.string().regex(/^[A-Za-z0-9_-]{43,128}$/);
const handoffCode = z.string().regex(/^[A-Za-z0-9_-]{20,128}$/);

export const AuthHandoffClientTypeSchema = z.enum(['ANDROID', 'EXTENSION']);
export type AuthHandoffClientType = z.infer<typeof AuthHandoffClientTypeSchema>;

export const AuthHandoffIssueSchema = z.strictObject({
  codeChallenge: pkceValue,
  clientType: AuthHandoffClientTypeSchema.default('ANDROID'),
});
export type AuthHandoffIssueInput = z.infer<typeof AuthHandoffIssueSchema>;

export const AuthHandoffIssueResultSchema = z.object({
  code: handoffCode,
  expiresInSeconds: z.number().int().positive(),
});
export type AuthHandoffIssueResult = z.infer<typeof AuthHandoffIssueResultSchema>;

export const AuthHandoffExchangeSchema = z.strictObject({
  code: handoffCode,
  codeVerifier: pkceValue,
});
export type AuthHandoffExchangeInput = z.infer<typeof AuthHandoffExchangeSchema>;
