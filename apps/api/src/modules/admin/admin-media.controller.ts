import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { CurrentUser, type CurrentUser as User } from '../../common/auth/current-user.decorator';
import { Roles } from '../../common/auth/roles.guard';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { AdminService } from './admin.service';
import {
  AdminCreateMediaAssetDto,
  AdminMediaAssetDto,
  AdminMediaAssetListDto,
  AdminUpdateMediaAssetDto,
  CatalogIdDto,
} from './admin.dto';

@ApiTags('Admin')
@Roles('ADMIN')
@Controller('admin/media-assets')
export class AdminMediaController {
  constructor(private readonly admin: AdminService) {}
  @Get()
  @ApiOperation({
    summary: 'List managed media assets including inactive ones',
    operationId: 'admin_listMediaAssets',
  })
  @ZodResponse({ status: 200, type: AdminMediaAssetListDto })
  @ApiErrors('FORBIDDEN')
  list() {
    return this.admin.listMedia();
  }

  @Post()
  @ApiOperation({
    summary: 'Create an approved static or video asset',
    operationId: 'admin_createMediaAsset',
  })
  @ZodResponse({ status: 201, type: AdminMediaAssetDto })
  @ApiErrors('FORBIDDEN', 'VALIDATION_FAILED')
  create(@CurrentUser() user: User, @Body() body: AdminCreateMediaAssetDto) {
    return this.admin.createMedia(user.id, body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit media asset metadata', operationId: 'admin_updateMediaAsset' })
  @ZodResponse({ status: 200, type: AdminMediaAssetDto })
  @ApiErrors('FORBIDDEN', 'NOT_FOUND', 'VALIDATION_FAILED')
  update(
    @CurrentUser() user: User,
    @Param() param: CatalogIdDto,
    @Body() body: AdminUpdateMediaAssetDto,
  ) {
    return this.admin.updateMedia(user.id, param.id, body);
  }
}
