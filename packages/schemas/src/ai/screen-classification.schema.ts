import { DISTRACTION_CATEGORIES, SCREEN_REASON_CODES, SCREEN_RELEVANCES } from '@fokuslah/shared';
import { z } from 'zod';

/** Provider output only: neither arbitrary reasoning nor request context may cross this boundary. */
export const ScreenClassificationSchema = z.strictObject({
  relevance: z.enum(SCREEN_RELEVANCES),
  category: z.enum(DISTRACTION_CATEGORIES).nullable(),
  confidence: z.number().min(0).max(1),
  reasonCode: z.enum(SCREEN_REASON_CODES),
});

export type ScreenClassification = z.infer<typeof ScreenClassificationSchema>;
