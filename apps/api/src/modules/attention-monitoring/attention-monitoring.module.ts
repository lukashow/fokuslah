import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { Clock } from '../../common/clock/clock';
import { CalibrationProfilesController } from './calibration-profiles.controller';
import { CalibrationProfilesRepository } from './calibration-profiles.repository';
import { CalibrationProfilesService } from './calibration-profiles.service';

@Module({
  imports: [DatabaseModule],
  controllers: [CalibrationProfilesController],
  providers: [CalibrationProfilesRepository, CalibrationProfilesService, Clock],
  exports: [CalibrationProfilesService],
})
export class AttentionMonitoringModule {}
