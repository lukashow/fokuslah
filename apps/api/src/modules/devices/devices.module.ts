import { Module } from '@nestjs/common';
import { BrowserEnforcementGuard } from '../../common/auth/browser-enforcement.guard';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { DevicesController } from './devices.controller';
import { DevicesRepository } from './devices.repository';
import { DevicesService } from './devices.service';

@Module({
  imports: [DatabaseModule],
  controllers: [DevicesController],
  providers: [BrowserEnforcementGuard, DevicesRepository, DevicesService],
})
export class DevicesModule {}
