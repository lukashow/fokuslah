import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RealtimeModule } from '../../infrastructure/realtime/realtime.module';
import { REALTIME_SESSION_HANDLER } from '../../infrastructure/realtime/realtime-session.handler';
import { NotificationsModule } from '../notifications/notifications.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { UsersModule } from '../users/users.module';
import { EnforcementStateModule } from '../enforcement/enforcement-state.module';
import { Clock } from '../../common/clock/clock';
import { AiModule } from '../../infrastructure/ai/ai.module';
import { FocusSessionsController } from './focus-sessions.controller';
import { FocusSessionsRepository } from './focus-sessions.repository';
import { FocusSessionsService } from './focus-sessions.service';
import { SessionAiSummaryService } from './session-ai-summary.service';
import { SessionDraftService } from './session-draft.service';
import { SessionTaskPickerService } from './session-task-picker.service';
import { SessionWatchdogService } from './session-watchdog.service';

import { ScreenBindingModule } from '../screen-monitoring/screen-binding.module';

@Module({
  imports: [
    EnforcementStateModule,
    ScreenBindingModule,
    DatabaseModule,
    RealtimeModule,
    NotificationsModule,
    UsersModule,
    AnalyticsModule,
    AiModule,
  ],
  controllers: [FocusSessionsController],
  providers: [
    FocusSessionsRepository,
    FocusSessionsService,
    SessionDraftService,
    SessionTaskPickerService,
    SessionAiSummaryService,
    SessionWatchdogService,
    Clock,
    { provide: REALTIME_SESSION_HANDLER, useExisting: FocusSessionsService },
  ],
  exports: [FocusSessionsService],
})
export class FocusSessionsModule {}
