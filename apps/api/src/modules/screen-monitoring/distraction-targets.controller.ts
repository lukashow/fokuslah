import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import {
  ClientTypes,
  CurrentUser,
  type CurrentUser as User,
} from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { DistractionTargetsService } from './distraction-targets.service';
import {
  DistractionTargetDto,
  CreateDistractionTargetDto,
  CreateDistractionTargetsDto,
  UpdateDistractionTargetDto,
  FromPresetDto,
  TargetIdParamDto,
  PresetDto,
  PresetListQueryDto,
} from './dto/distraction-targets.dto';

@ApiTags('Distraction targets')
@Controller('distraction-targets')
export class DistractionTargetsController {
  constructor(private readonly targets: DistractionTargetsService) {}
  @Get()
  @ClientTypes('WEB', 'EXTENSION', 'ANDROID')
  @ApiOperation({
    summary: 'List your distraction targets',
    operationId: 'distractionTargets_list',
  })
  @ZodResponse({ status: 200, type: [DistractionTargetDto] })
  list(@CurrentUser() user: User) {
    return this.targets.list(user.id);
  }

  @Post()
  @ClientTypes('WEB', 'EXTENSION', 'ANDROID')
  @ApiOperation({ summary: 'Add a distraction target', operationId: 'distractionTargets_create' })
  @ZodResponse({ status: 201, type: DistractionTargetDto })
  @ApiErrors('DISTRACTION_TARGET_LIMIT', 'DISTRACTION_TARGET_EXISTS', 'VALIDATION_FAILED')
  create(@CurrentUser() user: User, @Body() body: CreateDistractionTargetDto) {
    return this.targets.create(user.id, body);
  }

  @Post('bulk')
  @ClientTypes('WEB', 'EXTENSION', 'ANDROID')
  @ApiOperation({
    summary: 'Add several distraction targets in one request',
    operationId: 'distractionTargets_createMany',
  })
  @ZodResponse({ status: 201, type: [DistractionTargetDto] })
  @ApiErrors('DISTRACTION_TARGET_LIMIT', 'VALIDATION_FAILED')
  createMany(@CurrentUser() user: User, @Body() body: CreateDistractionTargetsDto) {
    return this.targets.createMany(user.id, body);
  }

  @Post('from-preset')
  @ClientTypes('WEB', 'EXTENSION', 'ANDROID')
  @ApiOperation({
    summary: 'Copy missing items from an active distraction preset',
    operationId: 'distractionTargets_fromPreset',
  })
  @ZodResponse({ status: 201, type: [DistractionTargetDto] })
  @ApiErrors('DISTRACTION_TARGET_LIMIT', 'PRESET_NOT_FOUND', 'VALIDATION_FAILED')
  fromPreset(@CurrentUser() user: User, @Body() body: FromPresetDto) {
    return this.targets.fromPreset(user.id, body.presetId);
  }

  @Patch(':id')
  @ClientTypes('WEB', 'EXTENSION', 'ANDROID')
  @ApiOperation({
    summary: 'Update a distraction target',
    operationId: 'distractionTargets_update',
  })
  @ZodResponse({ status: 200, type: DistractionTargetDto })
  @ApiErrors('DISTRACTION_TARGET_NOT_FOUND', 'VALIDATION_FAILED')
  update(
    @CurrentUser() user: User,
    @Param() params: TargetIdParamDto,
    @Body() body: UpdateDistractionTargetDto,
  ) {
    return this.targets.update(user.id, params.id, body);
  }

  @Delete(':id')
  @ClientTypes('WEB', 'EXTENSION', 'ANDROID')
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'Target removed' })
  @ApiOperation({
    summary: 'Remove a distraction target',
    operationId: 'distractionTargets_delete',
  })
  @ApiErrors('DISTRACTION_TARGET_NOT_FOUND', 'VALIDATION_FAILED')
  remove(@CurrentUser() user: User, @Param() params: TargetIdParamDto) {
    return this.targets.remove(user.id, params.id);
  }
}

@ApiTags('Presets')
@Controller('presets')
export class PresetsController {
  constructor(private readonly targets: DistractionTargetsService) {}

  @Get()
  @ClientTypes('WEB', 'EXTENSION', 'ANDROID')
  @ApiOperation({ summary: 'List active presets', operationId: 'presets_list' })
  @ZodResponse({ status: 200, type: [PresetDto] })
  @ApiErrors('FEATURE_DISABLED', 'VALIDATION_FAILED')
  list(@Query() query: PresetListQueryDto) {
    return this.targets.listActivePresets(query.kind);
  }
}
