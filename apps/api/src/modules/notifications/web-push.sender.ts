import { Inject, Injectable, Logger } from '@nestjs/common';
import * as webpush from 'web-push';
import {
  NOTIFICATION_TYPE_DEFINITIONS,
  WEB_PUSH_TTL_CRITICAL_SECONDS,
  WEB_PUSH_TTL_NORMAL_SECONDS,
  type NotificationType,
} from '@fokuslah/shared';
import { Clock } from '../../common/clock/clock';
import { API_ENV, type ApiEnv } from '../../config/env';
import { NotificationsRepository } from './notifications.repository';
import type { PushChannel, PushPayload, PushSender } from './push-sender';

/** FR-NTF-03/BR-NR-07: VAPID Web Push with dead-endpoint cleanup. */
@Injectable()
export class WebPushSender implements PushSender {
  private readonly logger = new Logger(WebPushSender.name);
  private readonly configured: boolean;

  constructor(
    private readonly repository: NotificationsRepository,
    private readonly clock: Clock,
    @Inject(API_ENV)
    private readonly env: Pick<
      ApiEnv,
      'NODE_ENV' | 'VAPID_PUBLIC_KEY' | 'VAPID_PRIVATE_KEY' | 'VAPID_SUBJECT'
    >,
  ) {
    const subject =
      env.VAPID_SUBJECT ?? (env.NODE_ENV === 'production' ? '' : 'mailto:admin@example.test');
    this.configured = Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && subject);
    if (this.configured) {
      webpush.setVapidDetails(
        subject,
        env.VAPID_PUBLIC_KEY as string,
        env.VAPID_PRIVATE_KEY as string,
      );
    } else {
      this.logger.warn('VAPID keys are not configured; Web Push delivery is disabled');
    }
  }

  async send(userId: string, channel: PushChannel, payload: PushPayload): Promise<boolean> {
    if (channel !== 'WEB_PUSH' || !this.configured) return false;
    const subscriptions = await this.repository.listPushSubscriptions(userId);
    if (subscriptions.length === 0) return false;
    const critical =
      NOTIFICATION_TYPE_DEFINITIONS[payload.tag as NotificationType]?.critical ?? false;
    const ttl = critical ? WEB_PUSH_TTL_CRITICAL_SECONDS : WEB_PUSH_TTL_NORMAL_SECONDS;
    let delivered = false;
    await Promise.all(
      subscriptions.map(async (subscription) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: subscription.endpoint,
              keys: { p256dh: subscription.p256dh, auth: subscription.auth },
            },
            JSON.stringify(payload),
            { TTL: ttl },
          );
          await this.repository.recordPushSuccess(subscription.id, this.clock.now());
          delivered = true;
        } catch (error) {
          const status = (error as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) {
            // NR-07: the browser dropped this endpoint; stop trying forever.
            await this.repository.deletePushSubscriptionById(subscription.id);
          } else {
            await this.repository.recordPushFailure(subscription.id);
            this.logger.warn(`Web Push delivery failed (${status ?? 'unknown'})`);
          }
        }
      }),
    );
    return delivered;
  }
}
