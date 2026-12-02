import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RealtimeModule } from '../../infrastructure/realtime/realtime.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { API_ENV, type ApiEnv } from '../../config/env';
import { Clock } from '../../common/clock/clock';
import { DevicesModule } from '../devices/devices.module';
import { NotificationEmailQueue } from './email.queue';
import { NotificationEmailService } from './email.service';
import { NotificationDeliveryStore } from './notification-delivery.store';
import { NoActiveFocusState, NOTIFICATION_FOCUS_STATE } from './focus-state';
import { FcmPushSender } from './fcm-push-sender';
import { NotificationsController } from './notifications.controller';
import { NotificationsRepository } from './notifications.repository';
import { NotificationsService } from './notifications.service';
import { NoopPushSender, PUSH_SENDER, type PushSender } from './push-sender';

@Module({
  imports: [DatabaseModule, RedisModule, RealtimeModule, DevicesModule],
  controllers: [NotificationsController],
  providers: [
    NotificationsRepository,
    NotificationsService,
    NotificationDeliveryStore,
    NotificationEmailService,
    NotificationEmailQueue,
    NoopPushSender,
    FcmPushSender,
    NoActiveFocusState,
    {
      provide: PUSH_SENDER,
      useFactory: (env: ApiEnv, fcm: FcmPushSender, noop: NoopPushSender): PushSender =>
        env.FCM_SERVICE_ACCOUNT_JSON_BASE64 ? fcm : noop,
      inject: [API_ENV, FcmPushSender, NoopPushSender],
    },
    { provide: NOTIFICATION_FOCUS_STATE, useExisting: NoActiveFocusState },
    Clock,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
