import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { AiModule } from '../../infrastructure/ai/ai.module';
import { Clock } from '../../common/clock/clock';
import { HabitPlanService } from './habit-plan.service';
import { HabitsController } from './habits.controller';
import { HabitsRepository } from './habits.repository';
import { HabitsService } from './habits.service';

@Module({
  imports: [DatabaseModule, AiModule],
  controllers: [HabitsController],
  providers: [HabitsRepository, HabitsService, HabitPlanService, Clock],
  exports: [HabitsService],
})
export class HabitsModule {}
