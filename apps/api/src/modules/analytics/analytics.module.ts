import { Module } from '@nestjs/common';
import { Clock } from '../../common/clock/clock';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsRepository } from './analytics.repository';
import { AnalyticsService } from './analytics.service';
import { AnalyticsStatsService } from './analytics-stats.service';

/**
 * Analytics reads the database directly and never imports FocusSessionsModule:
 * FocusSessionsModule imports this module and calls the exported recompute
 * service after a session ends (FR-ANL-02), which keeps the dependency one-way.
 */
@Module({
  imports: [DatabaseModule],
  controllers: [AnalyticsController],
  providers: [AnalyticsRepository, AnalyticsService, AnalyticsStatsService, Clock],
  exports: [AnalyticsStatsService],
})
export class AnalyticsModule {}
