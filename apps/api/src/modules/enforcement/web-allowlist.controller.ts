import { Body, Controller, Delete, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import {
  CurrentUser,
  ClientTypes,
  type CurrentUser as User,
} from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import {
  AllowlistIdDto,
  AllowlistPresetDto,
  CreateWebAllowlistEntryDto,
  WebAllowlistEntryDto,
} from './dto/enforcement.dto';
import { EnforcementPolicyService } from './enforcement-policy.service';
import { EnforcementStateService } from './enforcement-state.service';
import { BrowserEnforcementGuard } from '../../common/auth/browser-enforcement.guard';

@ApiTags('Web allowlist')
@UseGuards(BrowserEnforcementGuard)
@Controller('web-allowlist')
export class WebAllowlistController {
  constructor(
    private readonly policy: EnforcementPolicyService,
    private readonly state: EnforcementStateService,
  ) {}
  @Get()
  @ClientTypes('WEB', 'EXTENSION', 'ANDROID')
  @ApiOperation({ operationId: 'webAllowlist_list', summary: 'List your allowed domains' })
  @ZodResponse({ status: 200, type: [WebAllowlistEntryDto] })
  @ApiErrors('FEATURE_DISABLED')
  list(@CurrentUser() u: User) {
    return this.policy.listAllowlist(u.id);
  }

  @Post()
  @ClientTypes('WEB', 'EXTENSION', 'ANDROID')
  @ApiOperation({ operationId: 'webAllowlist_create', summary: 'Allow a domain' })
  @ZodResponse({ status: 201, type: WebAllowlistEntryDto })
  @ApiErrors('FEATURE_DISABLED', 'ALLOWLIST_LIMIT', 'ALLOWLIST_ENTRY_EXISTS', 'VALIDATION_FAILED')
  async create(@CurrentUser() u: User, @Body() input: CreateWebAllowlistEntryDto) {
    const row = await this.policy.createAllowlist(u.id, input);
    await this.state.changed(u.id);
    return row;
  }

  @Post('from-preset')
  @ClientTypes('WEB', 'EXTENSION', 'ANDROID')
  @ApiOperation({
    operationId: 'webAllowlist_fromPreset',
    summary: 'Copy missing domains from an active allowlist preset',
  })
  @ZodResponse({ status: 201, type: [WebAllowlistEntryDto] })
  @ApiErrors('FEATURE_DISABLED', 'ALLOWLIST_LIMIT', 'PRESET_NOT_FOUND', 'VALIDATION_FAILED')
  async copy(@CurrentUser() u: User, @Body() input: AllowlistPresetDto) {
    const rows = await this.policy.copyAllowlist(u.id, input.presetId);
    await this.state.changed(u.id);
    return rows;
  }

  @Delete(':id')
  @HttpCode(204)
  @ClientTypes('WEB', 'EXTENSION', 'ANDROID')
  @ApiOperation({ operationId: 'webAllowlist_remove', summary: 'Remove your allowed domain' })
  @ApiNoContentResponse({ description: 'Removed' })
  @ApiErrors('FEATURE_DISABLED', 'NOT_FOUND', 'VALIDATION_FAILED')
  async remove(@CurrentUser() u: User, @Param() params: AllowlistIdDto) {
    await this.policy.deleteAllowlist(u.id, params.id);
    await this.state.changed(u.id);
  }
}
