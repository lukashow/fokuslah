import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { AmbienceController } from './ambience.controller';
import { AmbienceRepository } from './ambience.repository';
import { AmbienceService } from './ambience.service';

@Module({
  imports: [DatabaseModule],
  controllers: [AmbienceController],
  providers: [AmbienceRepository, AmbienceService],
  exports: [AmbienceService],
})
export class AmbienceModule {}
