import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RealtimeModule } from '../../infrastructure/realtime/realtime.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { Clock } from '../../common/clock/clock';
import { DevicesModule } from '../devices/devices.module';
import { NotificationEmailQueue } from './email.queue';
import { NotificationEmailService } from './email.service';
import { NotificationDeliveryStore } from './notification-delivery.store';
import { DatabaseFocusState, NOTIFICATION_FOCUS_STATE } from './focus-state';
import { FcmPushSender } from './fcm-push-sender';
import { NotificationsController } from './notifications.controller';
import { PushSubscriptionsController } from './push-subscriptions.controller';
import { PushSubscriptionsService } from './push-subscriptions.service';
import { NotificationsRepository } from './notifications.repository';
import { NotificationsService } from './notifications.service';
import { PUSH_SENDER, type PushChannel, type PushPayload, type PushSender } from './push-sender';
import { WebPushSender } from './web-push.sender';

@Module({
  imports: [DatabaseModule, RedisModule, RealtimeModule, DevicesModule],
  controllers: [NotificationsController, PushSubscriptionsController],
  providers: [
    NotificationsRepository,
    NotificationsService,
    PushSubscriptionsService,
    NotificationDeliveryStore,
    NotificationEmailService,
    NotificationEmailQueue,
    WebPushSender,
    FcmPushSender,
    DatabaseFocusState,
    {
      provide: PUSH_SENDER,
      useFactory: (web: WebPushSender, fcm: FcmPushSender): PushSender => ({
        async send(userId: string, channel: PushChannel, payload: PushPayload): Promise<boolean> {
          if (channel === 'WEB_PUSH') return web.send(userId, channel, payload);
          if (channel === 'ANDROID_PUSH') return fcm.send(userId, channel, payload);
          return false;
        },
        async sendData(userId: string, data: Record<string, string>): Promise<void> {
          await fcm.sendData(userId, data);
        },
      }),
      inject: [WebPushSender, FcmPushSender],
    },
    { provide: NOTIFICATION_FOCUS_STATE, useExisting: DatabaseFocusState },
    Clock,
  ],
  exports: [NotificationsService, NotificationEmailService],
})
export class NotificationsModule {}
