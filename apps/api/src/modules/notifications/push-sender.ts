import { Injectable } from '@nestjs/common';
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
  send(userId: string, channel: PushChannel, payload: PushPayload): Promise<void>;
  sendData?(userId: string, data: Record<string, string>): Promise<void>;
}

/**
 * Placeholder until Web Push (M6-04) and FCM (M8) provide real transports.
 * Throttle and DND decisions still run, so enabling a transport changes nothing
 * else in the delivery pipeline.
 */
@Injectable()
export class NoopPushSender implements PushSender {
  async send(): Promise<void> {
    // Intentionally empty: no push transport exists before M6/M8.
  }

  async sendData(): Promise<void> {
    // Intentionally empty: no push transport exists before M6/M8.
  }
}
