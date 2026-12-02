import { Module } from '@nestjs/common';
import { BoundaryModule } from './http.module';
import { AiModule } from '@/infrastructure/ai/ai.module';
import { DatabaseModule } from '@/infrastructure/database/database.module';
import { QueueModule } from '@/infrastructure/queue/queue.module';
import { RealtimeModule } from '@/infrastructure/realtime/realtime.module';
import { RedisModule } from '@/infrastructure/redis/redis.module';
import { HealthModule } from '@/modules/health/health.module';
import { AuthModule } from '@/modules/auth/auth.module';
import { NotificationsModule } from '@/modules/notifications/notifications.module';
import { UsersModule } from '@/modules/users/users.module';
import { TasksModule } from '@/modules/tasks/tasks.module';
import { HabitsModule } from '@/modules/habits/habits.module';
import { HydrationModule } from '@/modules/hydration/hydration.module';
import { AmbienceModule } from '@/modules/ambience/ambience.module';
import { AccountModule } from '@/modules/account/account.module';
import { FocusSessionsModule } from '@/modules/focus-sessions/focus-sessions.module';
import { AnalyticsModule } from '@/modules/analytics/analytics.module';
import { DevicesModule } from '@/modules/devices/devices.module';
import { CalendarModule } from '@/modules/calendar/calendar.module';
import { AdminModule } from '@/modules/admin/admin.module';
import { DistractionTargetsModule } from '@/modules/screen-monitoring/distraction-targets.module';
import { EnforcementModule } from '@/modules/enforcement/enforcement.module';

@Module({
  imports: [
    BoundaryModule,
    DatabaseModule,
    RedisModule,
    AiModule,
    QueueModule,
    RealtimeModule,
    HealthModule,
    AuthModule,
    NotificationsModule,
    UsersModule,
    TasksModule,
    HabitsModule,
    HydrationModule,
    AmbienceModule,
    AccountModule,
    FocusSessionsModule,
    AnalyticsModule,
    DevicesModule,
    CalendarModule,
    AdminModule,
    DistractionTargetsModule,
    EnforcementModule,
  ],
})
export class AppModule {}
