import type { NotificationChannel } from '@fokuslah/shared';

/** Exactly the payload allowed by NR-06: localized copy plus a deep-link path. */
export interface PushPayload {
  title: string;
  body: string;
  deepLink: string;
  tag: string;
}

export type PushChannel = Extract<NotificationChannel, 'WEB_PUSH' | 'ANDROID_PUSH'>;

export const PUSH_SENDER = Symbol('PUSH_SENDER');

export interface PushSender {
  /** True only when at least one transport accepted the payload. */
  send(userId: string, channel: PushChannel, payload: PushPayload): Promise<boolean>;
}
