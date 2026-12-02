import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RealtimeModule } from '../../infrastructure/realtime/realtime.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { Clock } from '../../common/clock/clock';
import { NotificationEmailQueue } from './email.queue';
import { NotificationEmailService } from './email.service';
import { NotificationDeliveryStore } from './notification-delivery.store';
import { DatabaseFocusState, NOTIFICATION_FOCUS_STATE } from './focus-state';
import { NotificationsController } from './notifications.controller';
import { PushSubscriptionsController } from './push-subscriptions.controller';
import { PushSubscriptionsService } from './push-subscriptions.service';
import { NotificationsRepository } from './notifications.repository';
import { NotificationsService } from './notifications.service';
import { PUSH_SENDER } from './push-sender';
import { WebPushSender } from './web-push.sender';

@Module({
  imports: [DatabaseModule, RedisModule, RealtimeModule],
  controllers: [NotificationsController, PushSubscriptionsController],
  providers: [
    NotificationsRepository,
    NotificationsService,
    PushSubscriptionsService,
    NotificationDeliveryStore,
    NotificationEmailService,
    NotificationEmailQueue,
    WebPushSender,
    DatabaseFocusState,
    { provide: PUSH_SENDER, useExisting: WebPushSender },
    { provide: NOTIFICATION_FOCUS_STATE, useExisting: DatabaseFocusState },
    Clock,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
