import {
  AnalyticsComparisonQuerySchema,
  AnalyticsComparisonSchema,
  AnalyticsDistractionsSchema,
  AnalyticsHoursSchema,
  AnalyticsInsightSchema,
  AnalyticsOverviewQuerySchema,
  AnalyticsOverviewSchema,
  AnalyticsRangeQuerySchema,
  AnalyticsScheduleSchema,
  AnalyticsTasksSchema,
  AnalyticsTrendSchema,
  AnalyticsTrendsQuerySchema,
} from '@fokuslah/schemas';
import { createZodDto } from 'nestjs-zod';

export class AnalyticsOverviewQueryDto extends createZodDto(AnalyticsOverviewQuerySchema) {}
export class AnalyticsTrendsQueryDto extends createZodDto(AnalyticsTrendsQuerySchema) {}
export class AnalyticsRangeQueryDto extends createZodDto(AnalyticsRangeQuerySchema) {}
export class AnalyticsComparisonQueryDto extends createZodDto(AnalyticsComparisonQuerySchema) {}

export class AnalyticsOverviewDto extends createZodDto(AnalyticsOverviewSchema) {}
export class AnalyticsTrendDto extends createZodDto(AnalyticsTrendSchema) {}
export class AnalyticsHoursDto extends createZodDto(AnalyticsHoursSchema) {}
export class AnalyticsDistractionsDto extends createZodDto(AnalyticsDistractionsSchema) {}
export class AnalyticsComparisonDto extends createZodDto(AnalyticsComparisonSchema) {}
export class AnalyticsInsightDto extends createZodDto(AnalyticsInsightSchema) {}
export class AnalyticsTasksDto extends createZodDto(AnalyticsTasksSchema) {}
export class AnalyticsScheduleDto extends createZodDto(AnalyticsScheduleSchema) {}
