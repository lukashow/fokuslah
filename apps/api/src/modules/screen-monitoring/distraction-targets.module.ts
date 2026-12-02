import { Module } from '@nestjs/common';
import { EnforcementStateModule } from '../enforcement/enforcement-state.module';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { Clock } from '../../common/clock/clock';
import { DistractionTargetsController, PresetsController } from './distraction-targets.controller';
import { DistractionTargetsRepository } from './distraction-targets.repository';
import { DistractionTargetsService } from './distraction-targets.service';
import { AiModule } from '../../infrastructure/ai/ai.module';
import { ScreenBindingModule } from './screen-binding.module';
import { ScreenChecksController } from './screen-checks.controller';
import { ScreenChecksRepository } from './screen-checks.repository';
import { ScreenChecksService } from './screen-checks.service';

@Module({
  imports: [DatabaseModule, AiModule, ScreenBindingModule, EnforcementStateModule],
  controllers: [ScreenChecksController, DistractionTargetsController, PresetsController],
  providers: [
    ScreenChecksRepository,
    ScreenChecksService,
    DistractionTargetsRepository,
    DistractionTargetsService,
    Clock,
  ],
  exports: [DistractionTargetsService],
})
export class DistractionTargetsModule {}
