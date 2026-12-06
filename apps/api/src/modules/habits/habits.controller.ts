import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import type { z } from 'zod';
import type { HabitCheckInSchema, HabitPlanSchema, HabitWithStatsSchema } from '@fokuslah/schemas';
import { CurrentUser, type CurrentUser as User } from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { HabitPlanService } from './habit-plan.service';
import { HabitsService } from './habits.service';
import {
  CreateHabitCheckInDto,
  CreateHabitDto,
  HabitCheckInDateParamDto,
  HabitCheckInDto,
  HabitCheckInQueryDto,
  HabitIdParamDto,
  HabitListQueryDto,
  HabitPlanDto,
  HabitPlanRequestDto,
  HabitWithStatsDto,
  UpdateHabitDto,
} from './dto/habits.dto';

type HabitBody = z.input<typeof HabitWithStatsSchema>;
type HabitPlanBody = z.input<typeof HabitPlanSchema>;
type HabitCheckInBody = z.input<typeof HabitCheckInSchema>;

@ApiTags('Habits')
@Controller('habits')
export class HabitsController {
  constructor(
    private readonly habits: HabitsService,
    private readonly planner: HabitPlanService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List habits', operationId: 'habits_list' })
  @ZodResponse({ status: 200, type: [HabitWithStatsDto] })
  async list(@CurrentUser() user: User, @Query() query: HabitListQueryDto) {
    return (await this.habits.list(user.id, query)) as unknown as HabitBody[];
  }

  @Post()
  @ApiOperation({ summary: 'Create a habit', operationId: 'habits_create' })
  @ZodResponse({ status: 201, type: HabitWithStatsDto })
  @ApiErrors('HABIT_LIMIT', 'VALIDATION_FAILED')
  async create(@CurrentUser() user: User, @Body() body: CreateHabitDto) {
    return (await this.habits.create(user.id, body)) as unknown as HabitBody;
  }

  @Post('plan')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Plan habits from a target', operationId: 'habits_plan' })
  @ZodResponse({ status: 200, type: HabitPlanDto })
  @ApiErrors('AI_PROVIDER_UNAVAILABLE', 'AI_INVALID_OUTPUT', 'VALIDATION_FAILED', 'RATE_LIMITED')
  async plan(@Body() body: HabitPlanRequestDto) {
    return (await this.planner.plan(body.target)) as unknown as HabitPlanBody;
  }

  @Get(':id/check-ins')
  @ApiOperation({ summary: 'List habit check-ins', operationId: 'habits_check_ins_list' })
  @ZodResponse({ status: 200, type: [HabitCheckInDto] })
  @ApiErrors('HABIT_NOT_FOUND', 'VALIDATION_FAILED')
  async checkIns(
    @CurrentUser() user: User,
    @Param() params: HabitIdParamDto,
    @Query() query: HabitCheckInQueryDto,
  ) {
    return (await this.habits.listCheckIns(
      user.id,
      params.id,
      query,
    )) as unknown as HabitCheckInBody[];
  }

  @Post(':id/check-ins')
  @ApiOperation({ summary: 'Add a habit check-in', operationId: 'habits_check_ins_create' })
  @ZodResponse({ status: 201, type: HabitWithStatsDto })
  @ApiErrors('HABIT_NOT_FOUND', 'HABIT_CHECKIN_DATE_INVALID', 'VALIDATION_FAILED')
  async addCheckIn(
    @CurrentUser() user: User,
    @Param() params: HabitIdParamDto,
    @Body() body: CreateHabitCheckInDto,
  ) {
    return (await this.habits.addCheckIn(user.id, params.id, body)) as unknown as HabitBody;
  }

  @Delete(':id/check-ins/:date')
  @ApiOperation({ summary: 'Remove a habit check-in', operationId: 'habits_check_ins_delete' })
  @ZodResponse({ status: 200, type: HabitWithStatsDto })
  @ApiErrors('HABIT_NOT_FOUND', 'HABIT_CHECKIN_NOT_FOUND', 'HABIT_CHECKIN_DATE_INVALID')
  async removeCheckIn(@CurrentUser() user: User, @Param() params: HabitCheckInDateParamDto) {
    return (await this.habits.removeCheckIn(
      user.id,
      params.id,
      params.date,
    )) as unknown as HabitBody;
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a habit', operationId: 'habits_update' })
  @ZodResponse({ status: 200, type: HabitWithStatsDto })
  @ApiErrors('HABIT_NOT_FOUND', 'HABIT_LIMIT', 'VALIDATION_FAILED')
  async update(
    @CurrentUser() user: User,
    @Param() params: HabitIdParamDto,
    @Body() body: UpdateHabitDto,
  ) {
    return (await this.habits.update(user.id, params.id, body)) as unknown as HabitBody;
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a habit', operationId: 'habits_delete' })
  @ApiErrors('HABIT_NOT_FOUND')
  async remove(@CurrentUser() user: User, @Param() params: HabitIdParamDto): Promise<void> {
    await this.habits.remove(user.id, params.id);
  }
}
