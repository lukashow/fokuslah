import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import type { z } from 'zod';
import type { AvailabilityWindowListSchema } from '@fokuslah/schemas';
import { CurrentUser, type CurrentUser as User } from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { CalendarService } from './calendar.service';
import { AvailabilityWindowsDto, ReplaceAvailabilityWindowsDto } from './dto/calendar.dto';

type AvailabilityBody = z.input<typeof AvailabilityWindowListSchema>;

/** Weekly availability template (FR-CAL-03, BR-CAL-02). */
@ApiTags('Calendar')
@Controller('availability-windows')
export class AvailabilityController {
  constructor(private readonly calendar: CalendarService) {}

  @Get()
  @ApiOperation({ summary: 'Get availability windows', operationId: 'availability_list' })
  @ZodResponse({ status: 200, type: AvailabilityWindowsDto })
  async list(@CurrentUser() user: User) {
    return (await this.calendar.getAvailability(user.id)) as unknown as AvailabilityBody;
  }

  @Put()
  @ApiOperation({ summary: 'Replace availability windows', operationId: 'availability_replace' })
  @ZodResponse({ status: 200, type: AvailabilityWindowsDto })
  @ApiErrors('AVAILABILITY_LIMIT', 'AVAILABILITY_OVERLAP', 'VALIDATION_FAILED')
  async replace(@CurrentUser() user: User, @Body() body: ReplaceAvailabilityWindowsDto) {
    return (await this.calendar.replaceAvailability(user.id, body)) as unknown as AvailabilityBody;
  }
}
