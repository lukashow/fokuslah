import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import type { z } from 'zod';
import type { CalendarEventListSchema, CalendarEventSchema } from '@fokuslah/schemas';
import { CurrentUser, type CurrentUser as User } from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { CalendarService } from './calendar.service';
import {
  CalendarEventDto,
  CalendarEventListDto,
  CalendarIdParamDto,
  CalendarRangeQueryDto,
  CreateCalendarEventDto,
  UpdateCalendarEventDto,
} from './dto/calendar.dto';

type CalendarEventBody = z.input<typeof CalendarEventSchema>;
type CalendarEventListBody = z.input<typeof CalendarEventListSchema>;

/** One-off calendar events (FR-CAL-04, domain-model §5.2). */
@ApiTags('Calendar')
@Controller('calendar-events')
export class CalendarEventsController {
  constructor(private readonly calendar: CalendarService) {}

  @Get()
  @ApiOperation({ summary: 'List calendar events', operationId: 'calendar_events_list' })
  @ZodResponse({ status: 200, type: CalendarEventListDto })
  @ApiErrors('CALENDAR_RANGE_TOO_LARGE', 'VALIDATION_FAILED')
  async list(@CurrentUser() user: User, @Query() query: CalendarRangeQueryDto) {
    return (await this.calendar.listEvents(user.id, {
      from: query.from,
      to: query.to,
    })) as unknown as CalendarEventListBody;
  }

  @Post()
  @ApiOperation({ summary: 'Create a calendar event', operationId: 'calendar_events_create' })
  @ZodResponse({ status: 201, type: CalendarEventDto })
  @ApiErrors('VALIDATION_FAILED')
  async create(@CurrentUser() user: User, @Body() body: CreateCalendarEventDto) {
    return (await this.calendar.createEvent(user.id, body)) as unknown as CalendarEventBody;
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a calendar event', operationId: 'calendar_events_update' })
  @ZodResponse({ status: 200, type: CalendarEventDto })
  @ApiErrors('CALENDAR_EVENT_NOT_FOUND', 'VALIDATION_FAILED')
  async update(
    @CurrentUser() user: User,
    @Param() params: CalendarIdParamDto,
    @Body() body: UpdateCalendarEventDto,
  ) {
    return (await this.calendar.updateEvent(
      user.id,
      params.id,
      body,
    )) as unknown as CalendarEventBody;
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a calendar event', operationId: 'calendar_events_delete' })
  @ApiErrors('CALENDAR_EVENT_NOT_FOUND')
  async remove(@CurrentUser() user: User, @Param() params: CalendarIdParamDto): Promise<void> {
    await this.calendar.deleteEvent(user.id, params.id);
  }
}
