import {
  CalendarUpdatedEventSchema,
  CompanionBoundEventSchema,
  CompanionCalibrationRelaySchema,
  CompanionCalibrationSchema,
  CompanionCheckResetSchema,
  CompanionHandProfileSchema,
  CompanionOfferClosedEventSchema,
  CompanionOfferEventSchema,
  CompanionSignalRelaySchema,
  CompanionSignalSchema,
  CompanionStatusEventSchema,
  FocusSessionStateSchema,
  NotificationSchema,
  SessionEndedEventSchema,
  SessionHeartbeatEventSchema,
  SessionHostEventSchema,
  UserUpdatedSchema,
} from '@fokuslah/schemas';
import { z } from 'zod';

/**
 * Realtime event catalog (architecture/realtime.md §4–5). Every event name has
 * a registered payload schema; `z.unknown()` is a placeholder replaced by the
 * owning feature module as it lands (M0-05+).
 */
export const serverToClientEvents = {
  'session:updated': FocusSessionStateSchema,
  'session:ended': SessionEndedEventSchema,
  'companion:status': CompanionStatusEventSchema,
  'companion:bound': CompanionBoundEventSchema,
  'companion:offer': CompanionOfferEventSchema,
  'companion:offer-closed': CompanionOfferClosedEventSchema,
  'companion:signal': CompanionSignalRelaySchema,
  'companion:calibration': CompanionCalibrationRelaySchema,
  'companion:hand-profile': CompanionHandProfileSchema,
  'companion:check-reset': CompanionCheckResetSchema,
  'user:updated': UserUpdatedSchema,
  'notification:created': NotificationSchema,
  'pairing:claimed': z.unknown(),
  'device:presence': z.unknown(),
  'enforcement:state': z.unknown(),
  'enforcement:device-status': z.unknown(),
  'calendar:updated': CalendarUpdatedEventSchema,
  'ai-job:updated': z.unknown(),
  'large-task:updated': z.unknown(),
  'room:state': z.unknown(),
  'room:timer': z.unknown(),
  'room:participant-joined': z.unknown(),
  'room:participant-left': z.unknown(),
  'room:participant-status': z.unknown(),
  'room:closed': z.unknown(),
} as const satisfies Record<string, z.ZodType>;

export const clientToServerEvents = {
  'session:host': SessionHostEventSchema,
  'session:heartbeat': SessionHeartbeatEventSchema,
  'companion:signal': CompanionSignalSchema,
  'companion:calibration': CompanionCalibrationSchema,
  'companion:hand-profile': CompanionHandProfileSchema,
  'companion:check-reset': CompanionCheckResetSchema,
  'extension:active-tab': z.unknown(),
  'enforcement:ack': z.unknown(),
} as const satisfies Record<string, z.ZodType>;

export type ServerToClientEventName = keyof typeof serverToClientEvents;
export type ClientToServerEventName = keyof typeof clientToServerEvents;

export type ServerToClientEvents = {
  [K in ServerToClientEventName]: (payload: z.infer<(typeof serverToClientEvents)[K]>) => void;
};

export type ClientToServerEvents = {
  [K in ClientToServerEventName]: (payload: z.infer<(typeof clientToServerEvents)[K]>) => void;
};
