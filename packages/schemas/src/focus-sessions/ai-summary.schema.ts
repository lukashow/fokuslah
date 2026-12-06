import { z } from 'zod';

/** AI-generated narrative and recommendations for one ended session. */
export const SessionAiSummarySchema = z.strictObject({
  summary: z.string().trim().min(1).max(800),
  recommendations: z.array(z.string().trim().min(1).max(200)).min(1).max(5),
});

export type SessionAiSummary = z.infer<typeof SessionAiSummarySchema>;
