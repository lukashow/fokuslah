import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import type { z } from 'zod';
import type { FixedBlockListSchema, FixedBlockSchema } from '@fokuslah/schemas';
import { CurrentUser, type CurrentUser as User } from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { CalendarService } from './calendar.service';
import {
  CalendarIdParamDto,
  CreateFixedBlockDto,
  FixedBlockDto,
  FixedBlockListDto,
  UpdateFixedBlockDto,
} from './dto/calendar.dto';

type FixedBlockBody = z.input<typeof FixedBlockSchema>;
type FixedBlockListBody = z.input<typeof FixedBlockListSchema>;

/** Recurring fixed commitments such as sleep or classes (FR-CAL-04). */
@ApiTags('Calendar')
@Controller('fixed-blocks')
export class FixedBlocksController {
  constructor(private readonly calendar: CalendarService) {}

  @Get()
  @ApiOperation({ summary: 'List fixed blocks', operationId: 'fixed_blocks_list' })
  @ZodResponse({ status: 200, type: FixedBlockListDto })
  async list(@CurrentUser() user: User) {
    return (await this.calendar.listFixedBlocks(user.id)) as unknown as FixedBlockListBody;
  }

  @Post()
  @ApiOperation({ summary: 'Create a fixed block', operationId: 'fixed_blocks_create' })
  @ZodResponse({ status: 201, type: FixedBlockDto })
  @ApiErrors('FIXED_BLOCK_LIMIT', 'VALIDATION_FAILED')
  async create(@CurrentUser() user: User, @Body() body: CreateFixedBlockDto) {
    return (await this.calendar.createFixedBlock(user.id, body)) as unknown as FixedBlockBody;
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a fixed block', operationId: 'fixed_blocks_update' })
  @ZodResponse({ status: 200, type: FixedBlockDto })
  @ApiErrors('FIXED_BLOCK_NOT_FOUND', 'VALIDATION_FAILED')
  async update(
    @CurrentUser() user: User,
    @Param() params: CalendarIdParamDto,
    @Body() body: UpdateFixedBlockDto,
  ) {
    return (await this.calendar.updateFixedBlock(
      user.id,
      params.id,
      body,
    )) as unknown as FixedBlockBody;
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a fixed block', operationId: 'fixed_blocks_delete' })
  @ApiErrors('FIXED_BLOCK_NOT_FOUND')
  async remove(@CurrentUser() user: User, @Param() params: CalendarIdParamDto): Promise<void> {
    await this.calendar.deleteFixedBlock(user.id, params.id);
  }
}
