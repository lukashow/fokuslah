import { Module } from '@nestjs/common';
import { Clock } from '../../common/clock/clock';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RealtimeModule } from '../../infrastructure/realtime/realtime.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { AvailabilityController } from './availability.controller';
import { CalendarEventsController } from './calendar-events.controller';
import { CalendarController } from './calendar.controller';
import { CalendarRepository } from './calendar.repository';
import { CalendarScheduleQueue } from './calendar-schedule.queue';
import { CalendarSchedulingService } from './calendar-scheduling.service';
import { CalendarService } from './calendar.service';
import { FixedBlocksController } from './fixed-blocks.controller';
import {
  FlexibleBlocksController,
  FlexiblePlacementsController,
} from './flexible-blocks.controller';

@Module({
  imports: [DatabaseModule, RedisModule, RealtimeModule],
  controllers: [
    CalendarController,
    AvailabilityController,
    FixedBlocksController,
    FlexibleBlocksController,
    FlexiblePlacementsController,
    CalendarEventsController,
  ],
  providers: [
    CalendarRepository,
    CalendarService,
    CalendarSchedulingService,
    CalendarScheduleQueue,
    Clock,
  ],
})
export class CalendarModule {}
