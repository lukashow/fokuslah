import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RealtimeModule } from '../../infrastructure/realtime/realtime.module';
import { Clock } from '../../common/clock/clock';
import { TasksController } from './tasks.controller';
import { TasksRepository } from './tasks.repository';
import { TasksService } from './tasks.service';

@Module({
  imports: [DatabaseModule, RealtimeModule],
  controllers: [TasksController],
  providers: [TasksRepository, TasksService, Clock],
  exports: [TasksService],
})
export class TasksModule {}
