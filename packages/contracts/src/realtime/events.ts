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
  DevicePresenceEventSchema,
  EnforcementAckSchema,
  EnforcementDeviceStatusSchema,
  EnforcementStateSchema,
  ExtensionActiveTabSchema,
  ExtensionPairSchema,
  ExtensionPresenceSchema,
  ExtensionPrivacySchema,
  BrowserOnlyLeaseRequestSchema,
  BrowserOnlyLeaseReplySchema,
  ScreenBoundSchema,
  ScreenContextReplySchema,
  ScreenLiveRequestSchema,
  ScreenObserveSchema,
  ScreenPairSchema,
  ScreenPrivacyReplySchema,
  ScreenPrivacyRequestSchema,
  ScreenReadinessRequestSchema,
  ScreenReleaseSchema,
  ScreenSampleSchema,
  ScreenShareSchema,
  ScreenStatusSchema,
  ScreenSurfaceReplySchema,
  FocusSessionStateSchema,
  NotificationSchema,
  PairingClaimedEventSchema,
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
  'screen:surface-request': ScreenLiveRequestSchema,
  'screen:privacy-request': ScreenPrivacyRequestSchema,
  'screen:ready-request': ScreenReadinessRequestSchema,
  'screen:track-request': ScreenReadinessRequestSchema,
  'screen:context-request': ScreenLiveRequestSchema,
  'screen:bound': ScreenBoundSchema,
  'screen:status': ScreenStatusSchema,
  'screen:observe': ScreenObserveSchema,
  'session:updated': FocusSessionStateSchema,
  'session:ended': SessionEndedEventSchema,
  'extension:active-tab': ExtensionActiveTabSchema,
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
  'pairing:claimed': PairingClaimedEventSchema,
  'device:presence': DevicePresenceEventSchema,
  'enforcement:state': EnforcementStateSchema,
  'enforcement:device-status': EnforcementDeviceStatusSchema,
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
  'screen:fallback-lease': BrowserOnlyLeaseRequestSchema,
  'screen:pair': ScreenPairSchema,
  'extension:pair': ExtensionPairSchema,
  'extension:presence': ExtensionPresenceSchema,
  'screen:refresh': ScreenReleaseSchema,
  'screen:share': ScreenShareSchema,
  'screen:sample': ScreenSampleSchema,
  'screen:release': ScreenReleaseSchema,
  'extension:privacy': ExtensionPrivacySchema,
  'session:host': SessionHostEventSchema,
  'session:heartbeat': SessionHeartbeatEventSchema,
  'companion:signal': CompanionSignalSchema,
  'companion:calibration': CompanionCalibrationSchema,
  'companion:hand-profile': CompanionHandProfileSchema,
  'companion:check-reset': CompanionCheckResetSchema,
  'extension:active-tab': ExtensionActiveTabSchema,
  'enforcement:ack': EnforcementAckSchema,
} as const satisfies Record<string, z.ZodType>;

export type ServerToClientEventName = keyof typeof serverToClientEvents;
export type ClientToServerEventName = keyof typeof clientToServerEvents;

export type ServerToClientEvents = {
  [K in ServerToClientEventName]: K extends
    | 'screen:surface-request'
    | 'screen:context-request'
    | 'screen:privacy-request'
    | 'screen:ready-request'
    | 'screen:track-request'
    ? (
        payload: z.infer<(typeof serverToClientEvents)[K]>,
        reply: (
          value:
            | (K extends 'screen:surface-request'
                ? z.infer<typeof ScreenSurfaceReplySchema>
                : K extends
                      'screen:privacy-request' | 'screen:ready-request' | 'screen:track-request'
                  ? z.infer<typeof ScreenPrivacyReplySchema>
                  : z.infer<typeof ScreenContextReplySchema>)
            | null,
        ) => void,
      ) => void
    : (payload: z.infer<(typeof serverToClientEvents)[K]>) => void;
};

export type ClientToServerEvents = {
  [K in ClientToServerEventName]: K extends 'screen:fallback-lease'
    ? (
        payload: z.infer<typeof BrowserOnlyLeaseRequestSchema>,
        reply: (lease: z.infer<typeof BrowserOnlyLeaseReplySchema>) => void,
      ) => void
    : K extends 'screen:sample' | 'screen:pair' | 'screen:share'
      ? (payload: z.infer<(typeof clientToServerEvents)[K]>, reply: (ok: boolean) => void) => void
      : (payload: z.infer<(typeof clientToServerEvents)[K]>) => void;
};
