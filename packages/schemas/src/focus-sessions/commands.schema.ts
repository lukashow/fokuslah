import { SESSION_ABORT_REASON_MAX, SESSION_PHASES } from '@fokuslah/shared';
import { z } from 'zod';

/**
 * Command bodies for focus-sessions §6. `connectionId` is the caller's socket id
 * where a command is restricted to the session host (FR-SES-05); a request
 * without the host connection id gets `SESSION_NOT_HOST`.
 */
const HostConnectionSchema = z.string().min(1).max(128);

/** Idempotent phase advance (BR-SES-08/11): a stale expected pair is a no-op. */
export const AdvanceFocusSessionSchema = z.strictObject({
  expectedPhase: z.enum(SESSION_PHASES),
  expectedCycle: z.int().positive(),
  connectionId: HostConnectionSchema.optional(),
});

export type AdvanceFocusSessionInput = z.infer<typeof AdvanceFocusSessionSchema>;

export const ExtendFocusSessionSchema = z.strictObject({
  minutes: z.union([z.literal(5), z.literal(10), z.literal(15)]),
});

export type ExtendFocusSessionInput = z.infer<typeof ExtendFocusSessionSchema>;

export const EndFocusSessionSchema = z.strictObject({
  abortReasonText: z.string().trim().max(SESSION_ABORT_REASON_MAX).optional(),
});

export type EndFocusSessionInput = z.infer<typeof EndFocusSessionSchema>;

/** BR-SES-20a: replaces the selection; `currentTaskId` is required with tasks. */
export const SetSessionTasksSchema = z.strictObject({
  taskIds: z.array(z.uuid()),
  currentTaskId: z.uuid().nullable(),
});

export type SetSessionTasksInput = z.infer<typeof SetSessionTasksSchema>;

/** BR-SES-20b: switches the current task inside the existing selection. */
export const SetCurrentTaskSchema = z.strictObject({ taskId: z.uuid() });

export type SetCurrentTaskInput = z.infer<typeof SetCurrentTaskSchema>;

/** BR-SES-10: another owner client takes over the timer. */
export const ClaimHostSchema = z.strictObject({ connectionId: HostConnectionSchema });

export type ClaimHostInput = z.infer<typeof ClaimHostSchema>;

export const AutoPauseFocusSessionSchema = z.strictObject({
  distractionEventId: z.uuid(),
  connectionId: HostConnectionSchema.optional(),
});

export type AutoPauseFocusSessionInput = z.infer<typeof AutoPauseFocusSessionSchema>;

export const AutoResumeFocusSessionSchema = z.strictObject({
  connectionId: HostConnectionSchema.optional(),
});

export type AutoResumeFocusSessionInput = z.infer<typeof AutoResumeFocusSessionSchema>;
