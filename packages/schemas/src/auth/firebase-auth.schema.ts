import { z } from 'zod';
import { RegisterSchema } from './register.schema';

const idToken = z.string().min(1).max(16_384);
const githubAccessToken = z
  .string()
  .min(1)
  .max(2_048)
  .regex(/^[A-Za-z0-9_-]+$/)
  .meta({ writeOnly: true })
  .optional();
export const FirebaseExchangeSchema = z.discriminatedUnion('intent', [
  z.strictObject({ intent: z.literal('LOGIN'), idToken, githubAccessToken }),
  RegisterSchema.omit({ email: true, password: true })
    .extend({ intent: z.literal('SIGNUP'), idToken, githubAccessToken })
    .strict(),
]);
export type FirebaseExchangeInput = z.infer<typeof FirebaseExchangeSchema>;

export const FirebaseReauthSchema = z.strictObject({ idToken, githubAccessToken });
export const FirebaseDeletionProofSchema = z.strictObject({
  proof: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});
export type FirebaseDeletionProofInput = z.infer<typeof FirebaseDeletionProofSchema>;
