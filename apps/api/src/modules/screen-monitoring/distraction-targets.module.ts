import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { Clock } from '../../common/clock/clock';
import { DistractionTargetsController, PresetsController } from './distraction-targets.controller';
import { DistractionTargetsRepository } from './distraction-targets.repository';
import { DistractionTargetsService } from './distraction-targets.service';
@Module({
  imports: [DatabaseModule],
  controllers: [DistractionTargetsController, PresetsController],
  providers: [DistractionTargetsRepository, DistractionTargetsService, Clock],
  exports: [DistractionTargetsService],
})
export class DistractionTargetsModule {}
