import { StorageModule } from '../../infrastructure/storage/storage.module';
import { ProfileAvatarController, ProfileAvatarService } from './profile-avatar';
import { Module } from '@nestjs/common';
import { EnforcementStateModule } from '../enforcement/enforcement-state.module';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RealtimeModule } from '../../infrastructure/realtime/realtime.module';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { Clock } from '../../common/clock/clock';
import { UsersController } from './users.controller';
import { UsersRepository } from './users.repository';
import { UsersService } from './users.service';

@Module({
  imports: [
    DatabaseModule,
    StorageModule,
    RealtimeModule,
    AuthModule,
    NotificationsModule,
    EnforcementStateModule,
  ],
  controllers: [UsersController, ProfileAvatarController],
  providers: [ProfileAvatarService, UsersRepository, UsersService, Clock],
  exports: [UsersService],
})
export class UsersModule {}
