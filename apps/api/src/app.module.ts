import { Module } from '@nestjs/common';
import { AuthModule } from '../modules/auth/auth.module';
import { UsersModule } from '../modules/users/users.module';
import { NotificationsModule } from '../modules/notifications/notifications.module';
import { AiModule } from '../modules/ai/ai.module';

@Module({
  imports: [AuthModule, UsersModule, NotificationsModule, AiModule],
})
export class AppModule {}
