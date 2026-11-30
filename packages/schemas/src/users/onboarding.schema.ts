import { ONBOARDING_STEPS } from '@fokuslah/shared';
import { z } from 'zod';

/** `PATCH /users/me/onboarding` (FR-USR-07). */
export const OnboardingStepSchema = z.object({
  step: z.enum(ONBOARDING_STEPS),
  data: z.record(z.string(), z.unknown()).optional(),
});

export type OnboardingStepInput = z.infer<typeof OnboardingStepSchema>;
