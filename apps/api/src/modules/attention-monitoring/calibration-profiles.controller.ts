import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import {
  ClientTypes,
  CurrentUser,
  type CurrentUser as User,
} from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { CalibrationProfilesService } from './calibration-profiles.service';
import {
  CalibrationProfileDto,
  CreateCalibrationProfileDto,
  ProfileIdParamDto,
  UpdateCalibrationProfileDto,
} from './dto/calibration-profile.dto';

@ApiTags('Calibration profiles')
@Controller('calibration-profiles')
export class CalibrationProfilesController {
  constructor(private readonly profiles: CalibrationProfilesService) {}

  @Get()
  @ClientTypes('WEB')
  @ApiOperation({
    summary: 'List calibration profiles',
    operationId: 'calibrationProfiles_list',
  })
  @ZodResponse({ status: 200, type: [CalibrationProfileDto] })
  list(@CurrentUser() user: User) {
    return this.profiles.list(user.id);
  }

  @Post()
  @ClientTypes('WEB')
  @ApiOperation({
    summary: 'Create a calibration profile',
    operationId: 'calibrationProfiles_create',
  })
  @ZodResponse({ status: 201, type: CalibrationProfileDto })
  @ApiErrors(
    'CALIBRATION_PROFILE_LIMIT',
    'CALIBRATION_PROFILE_NAME_TAKEN',
    'VALIDATION_FAILED',
  )
  create(@CurrentUser() user: User, @Body() body: CreateCalibrationProfileDto) {
    return this.profiles.create(user.id, body);
  }

  @Patch(':id')
  @ClientTypes('WEB')
  @ApiOperation({
    summary: 'Update a calibration profile',
    operationId: 'calibrationProfiles_update',
  })
  @ZodResponse({ status: 200, type: CalibrationProfileDto })
  @ApiErrors('CALIBRATION_PROFILE_NOT_FOUND', 'CALIBRATION_PROFILE_NAME_TAKEN', 'VALIDATION_FAILED')
  update(
    @CurrentUser() user: User,
    @Param() params: ProfileIdParamDto,
    @Body() body: UpdateCalibrationProfileDto,
  ) {
    return this.profiles.update(user.id, params.id, body);
  }

  @Delete(':id')
  @ClientTypes('WEB')
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'Profile deleted' })
  @ApiOperation({
    summary: 'Delete a calibration profile',
    operationId: 'calibrationProfiles_delete',
  })
  @ApiErrors('CALIBRATION_PROFILE_NOT_FOUND')
  remove(@CurrentUser() user: User, @Param() params: ProfileIdParamDto) {
    return this.profiles.remove(user.id, params.id);
  }
}
