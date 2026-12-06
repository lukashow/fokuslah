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
    .partial({ displayName: true })
    .extend({ intent: z.literal('SIGNUP'), idToken, githubAccessToken })
    .strict(),
]);
export type FirebaseExchangeInput = z.infer<typeof FirebaseExchangeSchema>;

export const FirebaseReauthSchema = z.strictObject({ idToken, githubAccessToken });
export const FirebaseDeletionProofSchema = z.strictObject({
  proof: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});

export const FirebaseLinkMethodSchema = z.enum(['password', 'google.com', 'github.com']);
export type FirebaseLinkMethod = z.infer<typeof FirebaseLinkMethodSchema>;
export const FirebaseApprovedMethodsSchema = z.partialRecord(
  FirebaseLinkMethodSchema,
  z.string().min(1).max(256),
);
export type FirebaseApprovedMethods = z.infer<typeof FirebaseApprovedMethodsSchema>;
const linkToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export const FirebaseLinkStartSchema = z.strictObject({
  method: FirebaseLinkMethodSchema,
  original: z.discriminatedUnion('kind', [
    z.strictObject({
      kind: z.literal('LEGACY'),
      password: z.string().min(1).max(72).meta({ writeOnly: true }),
    }),
    z.strictObject({ kind: z.literal('FIREBASE'), idToken, githubAccessToken }),
    z.strictObject({ kind: z.literal('SESSION') }),
  ]),
});
export type FirebaseLinkStartInput = z.infer<typeof FirebaseLinkStartSchema>;
export const FirebaseLinkAttemptSchema = z.strictObject({ attempt: linkToken });
export const FirebaseLinkCompleteSchema = z.strictObject({
  attempt: linkToken,
  idToken,
  githubAccessToken,
});
export type FirebaseLinkCompleteInput = z.infer<typeof FirebaseLinkCompleteSchema>;
export const FirebaseLinkMethodsSchema = z.strictObject({
  legacyPassword: z.boolean(),
  firebaseIdentity: z.boolean(),
  methods: z.array(FirebaseLinkMethodSchema),
  currentMethod: FirebaseLinkMethodSchema.optional(),
  canUseSessionProof: z.literal(true).optional(),
});
