import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import type { z } from 'zod';
import type {
  CalendarViewSchema,
  CountdownListSchema,
  FreeTimeResponseSchema,
} from '@fokuslah/schemas';
import { CurrentUser, type CurrentUser as User } from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { CalendarService } from './calendar.service';
import {
  CalendarRangeQueryDto,
  CalendarViewDto,
  CountdownListDto,
  FreeTimeDto,
} from './dto/calendar.dto';

type CalendarViewBody = z.input<typeof CalendarViewSchema>;
type FreeTimeBody = z.input<typeof FreeTimeResponseSchema>;
type CountdownListBody = z.input<typeof CountdownListSchema>;

/** Aggregated calendar view and free-time reads (features/calendar.md §6). */
@ApiTags('Calendar')
@Controller('calendar')
export class CalendarController {
  constructor(private readonly calendar: CalendarService) {}

  @Get()
  @ApiOperation({ summary: 'Get the aggregated calendar view', operationId: 'calendar_view' })
  @ZodResponse({ status: 200, type: CalendarViewDto })
  @ApiErrors('CALENDAR_RANGE_TOO_LARGE', 'VALIDATION_FAILED')
  async view(@CurrentUser() user: User, @Query() query: CalendarRangeQueryDto) {
    return (await this.calendar.view(user.id, {
      from: query.from,
      to: query.to,
    })) as unknown as CalendarViewBody;
  }

  @Get('free-time')
  @ApiOperation({ summary: 'Get free focus time', operationId: 'calendar_free_time' })
  @ZodResponse({ status: 200, type: FreeTimeDto })
  @ApiErrors('CALENDAR_RANGE_TOO_LARGE', 'VALIDATION_FAILED')
  async freeTime(@CurrentUser() user: User, @Query() query: CalendarRangeQueryDto) {
    return (await this.calendar.freeTime(user.id, {
      from: query.from,
      to: query.to,
    })) as unknown as FreeTimeBody;
  }

  @Get('countdowns')
  @ApiOperation({ summary: 'Upcoming countdown events', operationId: 'calendar_countdowns' })
  @ZodResponse({ status: 200, type: CountdownListDto })
  async countdowns(@CurrentUser() user: User) {
    return (await this.calendar.countdowns(user.id)) as unknown as CountdownListBody;
  }
}
