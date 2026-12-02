import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { Clock } from '../../common/clock/clock';
import { HydrationController } from './hydration.controller';
import { HydrationRepository } from './hydration.repository';
import { HydrationService } from './hydration.service';

@Module({
  imports: [DatabaseModule],
  controllers: [HydrationController],
  providers: [HydrationRepository, HydrationService, Clock],
  exports: [HydrationService],
})
export class HydrationModule {}
