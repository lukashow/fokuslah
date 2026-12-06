import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RealtimeModule } from '../../infrastructure/realtime/realtime.module';
import { Clock } from '../../common/clock/clock';
import { AiModule } from '../../infrastructure/ai/ai.module';
import { TaskFillService } from './task-fill.service';
import { TaskPlanService } from './task-plan.service';
import { TasksController } from './tasks.controller';
import { TasksRepository } from './tasks.repository';
import { TasksService } from './tasks.service';

@Module({
  imports: [DatabaseModule, RealtimeModule, AiModule],
  controllers: [TasksController],
  providers: [TasksRepository, TasksService, TaskFillService, TaskPlanService, Clock],
  exports: [TasksService],
})
export class TasksModule {}
