import { z } from 'zod';

export const UpdateProfileSchema = z.object({
  name: z.string().min(2).optional(),
  bio: z.string().max(250).optional(),
  timezone: z.string().default('UTC'),
});

export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>;
