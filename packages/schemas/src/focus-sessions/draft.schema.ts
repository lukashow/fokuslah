import { SESSION_CATEGORIES, SESSION_MAX_TASKS } from '@fokuslah/shared';
import { z } from 'zod';

/** AI-generated setup copy for a focus session (FR-SES-01b companion). */
export const SessionDraftSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  category: z.enum(SESSION_CATEGORIES),
  description: z.string().trim().min(1).max(500),
});

export type SessionDraft = z.infer<typeof SessionDraftSchema>;

export const GenerateSessionDraftSchema = z.strictObject({
  taskIds: z.array(z.uuid()).min(1).max(SESSION_MAX_TASKS),
});

export type GenerateSessionDraftInput = z.infer<typeof GenerateSessionDraftSchema>;
