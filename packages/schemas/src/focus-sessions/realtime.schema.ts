import { z } from 'zod';
import { FocusSessionStateSchema } from './focus-session.schema';
import { SessionMetricsSnapshotSchema } from './storage.schema';

/** realtime.md §4–5: payloads for the focus-session socket events. */
export const SessionHostEventSchema = z.strictObject({ sessionId: z.uuid() });

export type SessionHostEvent = z.infer<typeof SessionHostEventSchema>;

export const SessionHeartbeatEventSchema = z.strictObject({ sessionId: z.uuid() });

export type SessionHeartbeatEvent = z.infer<typeof SessionHeartbeatEventSchema>;

export const SessionUpdatedEventSchema = FocusSessionStateSchema;

export type SessionUpdatedEvent = z.infer<typeof SessionUpdatedEventSchema>;

export const SessionEndedEventSchema = z.object({
  sessionId: z.uuid(),
  status: z.enum(['COMPLETED', 'ABORTED']),
  metrics: SessionMetricsSnapshotSchema,
});

export type SessionEndedEvent = z.infer<typeof SessionEndedEventSchema>;
