import { z } from 'zod';
import { LoginSchema } from '../auth/login.schema';
import { EmergencyUnlockSchema } from './requests.schema';
import { FocusSessionStateSchema } from '../focus-sessions/focus-session.schema';

/** Internal extension IPC only. Never accept a caller-selected URL or target domain. */
export const ExtensionCommandSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('SNAPSHOT') }),
  z.strictObject({ type: z.literal('BLOCKED_VIEW') }),
  z.strictObject({ type: z.literal('LOGIN'), ...LoginSchema.shape }),
  z.strictObject({ type: z.literal('LOGOUT') }),
  z.strictObject({
    type: z.literal('SESSION'),
    action: z.enum(['pause', 'resume', 'end']),
    expectedSessionId: z.uuid(),
  }),
  z.strictObject({ type: z.literal('OPEN_OPTIONS') }),
  z.strictObject({
    type: z.literal('OPEN_WEB'),
    destination: z.enum(['focus', 'register', 'distractions', 'enforcement']),
  }),
  z.strictObject({ type: z.literal('UNLOCK'), ...EmergencyUnlockSchema.shape }),
  z.strictObject({ type: z.literal('PREFERENCE'), nudge: z.boolean() }),
]);
export type ExtensionCommand = z.output<typeof ExtensionCommandSchema>;

// Use only fields needed for the popup, not task lists, monitoring preferences or activity text.
export const ExtensionSessionDisplaySchema = FocusSessionStateSchema.pick({
  id: true,
  name: true,
  status: true,
  currentPhase: true,
  runState: true,
  phasePlannedSeconds: true,
  phaseElapsedSeconds: true,
}).extend({ runStateChangedAt: z.iso.datetime(), serverTime: z.iso.datetime() });
export type ExtensionSessionDisplay = z.output<typeof ExtensionSessionDisplaySchema>;
