import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { StorageService } from './storage.service';

@Module({
  imports: [DatabaseModule],
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
