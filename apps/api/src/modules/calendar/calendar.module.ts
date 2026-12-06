import { Module } from '@nestjs/common';
import { Clock } from '../../common/clock/clock';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RealtimeModule } from '../../infrastructure/realtime/realtime.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AiModule } from '../../infrastructure/ai/ai.module';
import { AvailabilityController } from './availability.controller';
import { CalendarEventsController } from './calendar-events.controller';
import { CalendarController } from './calendar.controller';
import { CalendarRepository } from './calendar.repository';
import { CalendarScheduleQueue } from './calendar-schedule.queue';
import { CalendarSchedulingService } from './calendar-scheduling.service';
import { CalendarService } from './calendar.service';
import { FixedBlocksController } from './fixed-blocks.controller';
import { FixedCommitmentExtractionService } from './fixed-commitment-extraction.service';
import { TaskBlockJobsService } from './task-block-jobs.service';
import { TaskBlocksController } from './task-blocks.controller';
import {
  FlexibleBlocksController,
  FlexiblePlacementsController,
} from './flexible-blocks.controller';

@Module({
  imports: [DatabaseModule, RedisModule, RealtimeModule, NotificationsModule, AiModule],
  controllers: [
    CalendarController,
    AvailabilityController,
    FixedBlocksController,
    FlexibleBlocksController,
    FlexiblePlacementsController,
    CalendarEventsController,
    TaskBlocksController,
  ],
  providers: [
    CalendarRepository,
    CalendarService,
    FixedCommitmentExtractionService,
    CalendarSchedulingService,
    CalendarScheduleQueue,
    TaskBlockJobsService,
    Clock,
  ],
})
export class CalendarModule {}
