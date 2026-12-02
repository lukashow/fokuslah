import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { Clock } from '../../common/clock/clock';
import { HabitsController } from './habits.controller';
import { HabitsRepository } from './habits.repository';
import { HabitsService } from './habits.service';

@Module({
  imports: [DatabaseModule],
  controllers: [HabitsController],
  providers: [HabitsRepository, HabitsService, Clock],
  exports: [HabitsService],
})
export class HabitsModule {}
