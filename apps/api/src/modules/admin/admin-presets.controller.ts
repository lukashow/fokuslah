import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { CurrentUser, type CurrentUser as User } from '../../common/auth/current-user.decorator';
import { Roles } from '../../common/auth/roles.guard';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { AdminService } from './admin.service';
import {
  AdminCreatePresetDto,
  AdminUpdatePresetDto,
  AdminPresetDto,
  AdminPresetListDto,
  AdminPresetQueryDto,
  CatalogIdDto,
} from './admin.dto';

@ApiTags('Admin')
@Roles('ADMIN')
@Controller('admin/presets')
export class AdminPresetsController {
  constructor(private readonly admin: AdminService) {}
  @Get()
  @ApiOperation({
    summary: 'List managed presets including inactive ones',
    operationId: 'admin_listPresets',
  })
  @ZodResponse({ status: 200, type: AdminPresetListDto })
  @ApiErrors('FORBIDDEN', 'FEATURE_DISABLED', 'VALIDATION_FAILED')
  list(@Query() query: AdminPresetQueryDto) {
    return this.admin.listPresets(query.kind);
  }

  @Post()
  @ApiOperation({ summary: 'Create a managed preset', operationId: 'admin_createPreset' })
  @ZodResponse({ status: 201, type: AdminPresetDto })
  @ApiErrors('FORBIDDEN', 'FEATURE_DISABLED', 'CONFLICT', 'VALIDATION_FAILED')
  create(@CurrentUser() user: User, @Body() body: AdminCreatePresetDto) {
    return this.admin.createPreset(user.id, body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit a managed preset', operationId: 'admin_updatePreset' })
  @ZodResponse({ status: 200, type: AdminPresetDto })
  @ApiErrors('FORBIDDEN', 'FEATURE_DISABLED', 'PRESET_NOT_FOUND', 'VALIDATION_FAILED')
  update(
    @CurrentUser() user: User,
    @Param() param: CatalogIdDto,
    @Body() body: AdminUpdatePresetDto,
  ) {
    return this.admin.updatePreset(user.id, param.id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete an inactive preset', operationId: 'admin_deletePreset' })
  @ApiNoContentResponse()
  @ApiErrors(
    'FORBIDDEN',
    'FEATURE_DISABLED',
    'PRESET_NOT_FOUND',
    'PRESET_ACTIVE',
    'VALIDATION_FAILED',
  )
  remove(@CurrentUser() user: User, @Param() param: CatalogIdDto) {
    return this.admin.removePreset(user.id, param.id);
  }
}
