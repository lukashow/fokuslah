import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { CurrentUser, type CurrentUser as User } from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { AnalyticsService } from './analytics.service';
import {
  AnalyticsComparisonDto,
  AnalyticsComparisonQueryDto,
  AnalyticsDistractionsDto,
  AnalyticsHoursDto,
  AnalyticsInsightDto,
  AnalyticsOverviewDto,
  AnalyticsOverviewQueryDto,
  AnalyticsRangeQueryDto,
  AnalyticsScheduleDto,
  AnalyticsTasksDto,
  AnalyticsTrendDto,
  AnalyticsTrendsQueryDto,
} from './dto/analytics.dto';

/** Owner-scoped productivity analytics (features/analytics.md §6). */
@ApiTags('Analytics')
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Get goal-period overview', operationId: 'analytics_overview' })
  @ZodResponse({ status: 200, type: AnalyticsOverviewDto })
  @ApiErrors('VALIDATION_FAILED')
  overview(@CurrentUser() user: User, @Query() query: AnalyticsOverviewQueryDto) {
    return this.analytics.overview(user.id, query);
  }

  @Get('trends')
  @ApiOperation({ summary: 'Get zero-filled trends', operationId: 'analytics_trends' })
  @ZodResponse({ status: 200, type: AnalyticsTrendDto })
  @ApiErrors('VALIDATION_FAILED', 'ANALYTICS_RANGE_TOO_LARGE')
  trends(@CurrentUser() user: User, @Query() query: AnalyticsTrendsQueryDto) {
    return this.analytics.trends(user.id, query);
  }

  @Get('hours')
  @ApiOperation({ summary: 'Get hour-of-day buckets', operationId: 'analytics_hours' })
  @ZodResponse({ status: 200, type: AnalyticsHoursDto })
  @ApiErrors('VALIDATION_FAILED', 'ANALYTICS_RANGE_TOO_LARGE')
  hours(@CurrentUser() user: User, @Query() query: AnalyticsRangeQueryDto) {
    return this.analytics.hours(user.id, query);
  }

  @Get('distractions')
  @ApiOperation({ summary: 'Get distraction breakdown', operationId: 'analytics_distractions' })
  @ZodResponse({ status: 200, type: AnalyticsDistractionsDto })
  @ApiErrors('VALIDATION_FAILED', 'ANALYTICS_RANGE_TOO_LARGE')
  distractions(@CurrentUser() user: User, @Query() query: AnalyticsRangeQueryDto) {
    return this.analytics.distractions(user.id, query);
  }

  @Get('comparison')
  @ApiOperation({
    summary: 'Compare with the previous period',
    operationId: 'analytics_comparison',
  })
  @ZodResponse({ status: 200, type: AnalyticsComparisonDto })
  @ApiErrors('VALIDATION_FAILED')
  comparison(@CurrentUser() user: User, @Query() query: AnalyticsComparisonQueryDto) {
    return this.analytics.comparison(user.id, query);
  }

  @Get('insights')
  @ApiOperation({ summary: 'Get rules-based insights', operationId: 'analytics_insights' })
  @ZodResponse({ status: 200, type: [AnalyticsInsightDto] })
  @ApiErrors('VALIDATION_FAILED', 'ANALYTICS_RANGE_TOO_LARGE')
  insights(@CurrentUser() user: User, @Query() query: AnalyticsRangeQueryDto) {
    return this.analytics.insights(user.id, query);
  }

  @Get('schedule')
  @ApiOperation({ summary: 'Get schedule adherence', operationId: 'analytics_schedule' })
  @ZodResponse({ status: 200, type: AnalyticsScheduleDto })
  @ApiErrors('ANALYTICS_RANGE_TOO_LARGE', 'VALIDATION_FAILED')
  schedule(@CurrentUser() user: User, @Query() query: AnalyticsRangeQueryDto) {
    return this.analytics.schedule(user.id, query);
  }

  @Get('tasks')
  @ApiOperation({ summary: 'Get per-task analytics', operationId: 'analytics_tasks' })
  @ZodResponse({ status: 200, type: AnalyticsTasksDto })
  @ApiErrors('VALIDATION_FAILED', 'ANALYTICS_RANGE_TOO_LARGE')
  tasks(@CurrentUser() user: User, @Query() query: AnalyticsRangeQueryDto) {
    return this.analytics.tasks(user.id, query);
  }
}
