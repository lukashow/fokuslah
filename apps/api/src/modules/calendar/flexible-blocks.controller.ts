import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import type { z } from 'zod';
import type {
  FlexibleBlockListSchema,
  FlexibleBlockSchema,
  FlexiblePlacementSchema,
} from '@fokuslah/schemas';
import { CurrentUser, type CurrentUser as User } from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { CalendarService } from './calendar.service';
import {
  CalendarIdParamDto,
  CreateFlexibleBlockDto,
  FlexibleBlockDto,
  FlexibleBlockListDto,
  FlexiblePlacementDto,
  UpdateFlexibleBlockDto,
  UpdateFlexiblePlacementDto,
} from './dto/calendar.dto';

type FlexibleBlockBody = z.input<typeof FlexibleBlockSchema>;
type FlexibleBlockListBody = z.input<typeof FlexibleBlockListSchema>;
type FlexiblePlacementBody = z.input<typeof FlexiblePlacementSchema>;

/** Flexible blocks and their occurrences (FR-CAL-04, BR-CAL-06/07). */
@ApiTags('Calendar')
@Controller('flexible-blocks')
export class FlexibleBlocksController {
  constructor(private readonly calendar: CalendarService) {}

  @Get()
  @ApiOperation({ summary: 'List flexible blocks', operationId: 'flexible_blocks_list' })
  @ZodResponse({ status: 200, type: FlexibleBlockListDto })
  async list(@CurrentUser() user: User) {
    return (await this.calendar.listFlexibleBlocks(user.id)) as unknown as FlexibleBlockListBody;
  }

  @Post()
  @ApiOperation({ summary: 'Create a flexible block', operationId: 'flexible_blocks_create' })
  @ZodResponse({ status: 201, type: FlexibleBlockDto })
  @ApiErrors('FLEXIBLE_BLOCK_LIMIT', 'VALIDATION_FAILED')
  async create(@CurrentUser() user: User, @Body() body: CreateFlexibleBlockDto) {
    return (await this.calendar.createFlexibleBlock(user.id, body)) as unknown as FlexibleBlockBody;
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a flexible block', operationId: 'flexible_blocks_update' })
  @ZodResponse({ status: 200, type: FlexibleBlockDto })
  @ApiErrors('FLEXIBLE_BLOCK_NOT_FOUND', 'VALIDATION_FAILED')
  async update(
    @CurrentUser() user: User,
    @Param() params: CalendarIdParamDto,
    @Body() body: UpdateFlexibleBlockDto,
  ) {
    return (await this.calendar.updateFlexibleBlock(
      user.id,
      params.id,
      body,
    )) as unknown as FlexibleBlockBody;
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a flexible block', operationId: 'flexible_blocks_delete' })
  @ApiErrors('FLEXIBLE_BLOCK_NOT_FOUND')
  async remove(@CurrentUser() user: User, @Param() params: CalendarIdParamDto): Promise<void> {
    await this.calendar.deleteFlexibleBlock(user.id, params.id);
  }
}

@ApiTags('Calendar')
@Controller('flexible-placements')
export class FlexiblePlacementsController {
  constructor(private readonly calendar: CalendarService) {}

  @Put(':id')
  @ApiOperation({ summary: 'Lock an occurrence to a slot', operationId: 'flexible_placements_put' })
  @ZodResponse({ status: 200, type: FlexiblePlacementDto })
  @ApiErrors('FLEXIBLE_PLACEMENT_NOT_FOUND', 'CALENDAR_SLOT_CONFLICT', 'VALIDATION_FAILED')
  async place(
    @CurrentUser() user: User,
    @Param() params: CalendarIdParamDto,
    @Body() body: UpdateFlexiblePlacementDto,
  ) {
    return (await this.calendar.updatePlacement(
      user.id,
      params.id,
      body.startsAt,
    )) as unknown as FlexiblePlacementBody;
  }

  @Delete(':id/user-placement')
  @ApiOperation({
    summary: 'Return an occurrence to automatic placement',
    operationId: 'flexible_placements_clear',
  })
  @ZodResponse({ status: 200, type: FlexiblePlacementDto })
  @ApiErrors('FLEXIBLE_PLACEMENT_NOT_FOUND')
  async clear(@CurrentUser() user: User, @Param() params: CalendarIdParamDto) {
    return (await this.calendar.clearPlacement(
      user.id,
      params.id,
    )) as unknown as FlexiblePlacementBody;
  }
}
