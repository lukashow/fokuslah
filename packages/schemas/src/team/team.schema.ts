import { z } from 'zod';

export const TeamSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(2),
  slug: z.string().min(2),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type TeamDto = z.infer<typeof TeamSchema>;
