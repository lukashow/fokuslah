import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import type { z } from 'zod';
import type { HydrationLogSchema } from '@fokuslah/schemas';
import { CurrentUser, type CurrentUser as User } from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { HydrationService } from './hydration.service';
import {
  CreateHydrationLogDto,
  HydrationLogDto,
  HydrationLogIdParamDto,
  HydrationSummaryDto,
  HydrationSummaryQueryDto,
} from './dto/hydration.dto';

type HydrationLogBody = z.input<typeof HydrationLogSchema>;

@ApiTags('Hydration')
@Controller('hydration-logs')
export class HydrationController {
  constructor(private readonly hydration: HydrationService) {}

  @Post()
  @ApiOperation({ summary: 'Log a glass of water', operationId: 'hydration_logs_create' })
  @ZodResponse({ status: 201, type: HydrationLogDto })
  @ApiErrors('VALIDATION_FAILED')
  async create(@CurrentUser() user: User, @Body() body: CreateHydrationLogDto) {
    return (await this.hydration.create(user.id, body)) as unknown as HydrationLogBody;
  }

  @Get('summary')
  @ApiOperation({
    summary: 'Read a day of hydration totals',
    operationId: 'hydration_logs_summary',
  })
  @ZodResponse({ status: 200, type: HydrationSummaryDto })
  @ApiErrors('VALIDATION_FAILED')
  async summary(@CurrentUser() user: User, @Query() query: HydrationSummaryQueryDto) {
    return this.hydration.summary(user.id, query);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a hydration log', operationId: 'hydration_logs_delete' })
  @ApiErrors('NOT_FOUND')
  async remove(@CurrentUser() user: User, @Param() params: HydrationLogIdParamDto): Promise<void> {
    await this.hydration.remove(user.id, params.id);
  }
}
