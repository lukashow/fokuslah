import {
  FOCUS_AIMS,
  ONBOARDING_STEPS,
  PROFILE_STATUS_MAX_CODE_POINTS,
  USER_CATEGORIES,
  USER_ROLES,
  USER_STATUSES,
} from '@fokuslah/shared';
import { z } from 'zod';
import { LocaleSchema, ThemeSchema, TimezoneSchema } from '../common/primitives.schema';

export const PreferencesSummarySchema = z.object({
  locale: LocaleSchema,
  theme: ThemeSchema,
  timezone: TimezoneSchema,
});

export const OnboardingProgressSchema = z.object({
  completed: z.boolean(),
  nextStep: z.enum(ONBOARDING_STEPS).nullable(),
  displayNameRequired: z.literal(true).optional(),
});

/** Optional owner-only profile text, with a code-point limit rather than UTF-16 length. */
const PronounsSchema = z
  .string()
  .trim()
  .refine((value) => [...value].length <= 50 && !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(value))
  .transform((value) => value || null)
  .nullable();
export const ProfileStatusSchema = z
  .discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('ONLINE') }),
    z.strictObject({ kind: z.literal('OFFLINE') }),
    z.strictObject({
      kind: z.literal('CUSTOM'),
      text: z
        .string()
        .trim()
        .min(1)
        .refine(
          (value) =>
            [...value].length <= PROFILE_STATUS_MAX_CODE_POINTS &&
            !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(value),
        ),
    }),
  ])
  .nullable();
export type ProfileStatus = z.infer<typeof ProfileStatusSchema>;
export const ProfileAvatarMultipartSchema = z.strictObject({ pixels: z.file() });
/** `GET /users/me` (FR-USR-01): never includes hashes or internal fields. */
export const MeSchema = z.object({
  id: z.uuid(),
  email: z.email().max(254),
  displayName: z.string().min(2).max(50),
  pronouns: z.string().nullable().optional(),
  createdAt: z.iso.datetime().optional(),
  profileStatus: ProfileStatusSchema.optional(),
  hasProfileAvatar: z.boolean().optional(),
  role: z.enum(USER_ROLES),
  status: z.enum(USER_STATUSES),
  emailVerified: z.boolean(),
  /** True only for Web broker identities; no provider identifier is returned. */
  firebaseSignIn: z.literal(true).optional(),
  legacyPasswordSignIn: z.literal(true).optional(),
  userCategory: z.enum(USER_CATEGORIES).nullable(),
  /** Onboarding §1 outcomes; empty until the first step is submitted. */
  focusAims: z.array(z.enum(FOCUS_AIMS)),
  onboardingCompleted: z.boolean(),
  onboarding: OnboardingProgressSchema,
  preferences: PreferencesSummarySchema,
});

export type Me = z.infer<typeof MeSchema>;

/** `PATCH /users/me` (FR-USR-02). */
export const UpdateMeSchema = z.strictObject({
  displayName: z.string().min(2).max(50).optional(),
  pronouns: PronounsSchema.optional(),
  profileStatus: ProfileStatusSchema.optional(),
  userCategory: z.enum(USER_CATEGORIES).nullable().optional(),
});

export type UpdateMeInput = z.infer<typeof UpdateMeSchema>;

/** `user:updated` realtime payload (features/users.md §7). */
export const UserUpdatedSchema = z.object({
  changed: z.array(z.enum(['profile', 'preferences', 'goals'])).min(1),
});

export type UserUpdated = z.infer<typeof UserUpdatedSchema>;
