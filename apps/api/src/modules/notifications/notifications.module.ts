import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RealtimeModule } from '../../infrastructure/realtime/realtime.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { Clock } from '../../common/clock/clock';
import { NotificationEmailQueue } from './email.queue';
import { NotificationEmailService } from './email.service';
import { NotificationDeliveryStore } from './notification-delivery.store';
import { NoActiveFocusState, NOTIFICATION_FOCUS_STATE } from './focus-state';
import { NotificationsController } from './notifications.controller';
import { NotificationsRepository } from './notifications.repository';
import { NotificationsService } from './notifications.service';
import { NoopPushSender, PUSH_SENDER } from './push-sender';

@Module({
  imports: [DatabaseModule, RedisModule, RealtimeModule],
  controllers: [NotificationsController],
  providers: [
    NotificationsRepository,
    NotificationsService,
    NotificationDeliveryStore,
    NotificationEmailService,
    NotificationEmailQueue,
    NoopPushSender,
    NoActiveFocusState,
    { provide: PUSH_SENDER, useExisting: NoopPushSender },
    { provide: NOTIFICATION_FOCUS_STATE, useExisting: NoActiveFocusState },
    Clock,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
