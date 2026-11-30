/**
 * Realtime event catalog (architecture/realtime.md §4–5). Event names are
 * fixed here; payload schemas are added to `packages/schemas/src/realtime/`
 * and registered in the maps below as each feature lands (M0-05+).
 */
export const SERVER_TO_CLIENT_EVENT_NAMES = [
  'session:updated',
  'session:ended',
  'companion:status',
  'companion:bound',
  'user:updated',
  'notification:created',
  'pairing:claimed',
  'device:presence',
  'enforcement:state',
  'enforcement:device-status',
  'calendar:updated',
  'ai-job:updated',
  'large-task:updated',
  'room:state',
  'room:timer',
  'room:participant-joined',
  'room:participant-left',
  'room:participant-status',
  'room:closed',
] as const;

export type ServerToClientEventName = (typeof SERVER_TO_CLIENT_EVENT_NAMES)[number];

export const CLIENT_TO_SERVER_EVENT_NAMES = [
  'session:host',
  'session:heartbeat',
  'companion:signal',
  'extension:active-tab',
  'enforcement:ack',
] as const;

export type ClientToServerEventName = (typeof CLIENT_TO_SERVER_EVENT_NAMES)[number];

/** Payload schema registries; filled by the owning feature modules. */
export const serverToClientEvents = {} as const;
export const clientToServerEvents = {} as const;
