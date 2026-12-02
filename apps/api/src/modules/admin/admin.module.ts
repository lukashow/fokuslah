import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RolesGuard } from '../../common/auth/roles.guard';
import { Clock } from '../../common/clock/clock';
import { AdminPresetsController } from './admin-presets.controller';
import { AdminMediaController } from './admin-media.controller';
import { AdminPresetsRepository } from './admin-presets.repository';
import { AdminMediaRepository } from './admin-media.repository';
import { AdminService } from './admin.service';
import { MediaManifest } from './media-manifest';

@Module({
  imports: [DatabaseModule],
  controllers: [AdminPresetsController, AdminMediaController],
  providers: [
    AdminPresetsRepository,
    AdminMediaRepository,
    AdminService,
    MediaManifest,
    RolesGuard,
    Clock,
  ],
})
export class AdminModule {}
