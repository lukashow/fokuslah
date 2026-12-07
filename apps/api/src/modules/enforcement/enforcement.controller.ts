import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Patch,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import {
  CurrentUser,
  ClientTypes,
  type CurrentUser as User,
} from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import {
  EnforcementAckDto,
  EnforcementInterceptsDto,
  InterceptsAcceptedDto,
  BrowserEnforcementStateDto,
  EmergencyUnlockDto,
  TemporaryUnlockDto,
  EnforcementSettingsDto,
  UpdateEnforcementSettingsDto,
} from './dto/enforcement.dto';
import { EnforcementPolicyService } from './enforcement-policy.service';
import { EnforcementOverridesService } from './enforcement-overrides.service';
import { EnforcementInterceptsService } from './enforcement-intercepts.service';
import { EnforcementAckService } from './enforcement-ack.service';
import { EnforcementStateService } from './enforcement-state.service';
import { EnforcementAccessGuard } from '../../common/auth/enforcement-access.guard';

@ApiTags('Enforcement')
@UseGuards(EnforcementAccessGuard)
@Controller('enforcement')
export class EnforcementController {
  constructor(
    private readonly policy: EnforcementPolicyService,
    private readonly overrides: EnforcementOverridesService,
    private readonly intercepts: EnforcementInterceptsService,
    private readonly acks: EnforcementAckService,
    private readonly state: EnforcementStateService,
  ) {}

  @Get('settings')
  @Header('Cache-Control', 'no-store')
  @ClientTypes('WEB', 'EXTENSION', 'ANDROID')
  @ApiOperation({
    operationId: 'enforcement_settings',
    summary: 'Read your browser enforcement settings',
  })
  @ZodResponse({ status: 200, type: EnforcementSettingsDto })
  @ApiErrors('FEATURE_DISABLED')
  async settings(@CurrentUser() u: User, @Res({ passthrough: true }) response: Response) {
    const { settings, saved } = await this.policy.settingsSnapshot(u.id);
    response.setHeader('X-Fokuslah-Settings-Saved', saved ? '1' : '0');
    return settings;
  }

  @Patch('settings')
  @ClientTypes('WEB', 'EXTENSION', 'ANDROID')
  @ApiOperation({
    operationId: 'enforcement_updateSettings',
    summary: 'Update your browser enforcement settings',
  })
  @ZodResponse({ status: 200, type: EnforcementSettingsDto })
  @ApiErrors('FEATURE_DISABLED', 'ENFORCEMENT_DAILY_GOAL_REQUIRED', 'VALIDATION_FAILED')
  async update(@CurrentUser() u: User, @Body() input: UpdateEnforcementSettingsDto) {
    const row = await this.policy.updateSettings(u.id, input);
    await this.state.changed(u.id);
    return row;
  }

  @Get('state')
  @Header('Cache-Control', 'no-store')
  @ClientTypes('WEB', 'EXTENSION', 'ANDROID')
  @ApiOperation({
    operationId: 'enforcement_state',
    summary: 'Read your versioned enforcement state',
  })
  @ZodResponse({ status: 200, type: BrowserEnforcementStateDto })
  @ApiErrors('FEATURE_DISABLED')
  getState(@CurrentUser() u: User) {
    return this.state.get(u.id, u.clientType === 'ANDROID');
  }

  @Post('temporary-unlock')
  @ClientTypes('WEB', 'EXTENSION', 'ANDROID')
  @ApiOperation({
    operationId: 'enforcement_temporaryUnlock',
    summary: 'Temporarily release the focus lock on a user pause or break',
  })
  @ZodResponse({ status: 201, type: BrowserEnforcementStateDto })
  @ApiErrors('FEATURE_DISABLED', 'ENFORCEMENT_UNLOCK_NOT_ALLOWED', 'VALIDATION_FAILED')
  async temporary(@CurrentUser() u: User, @Body() input: TemporaryUnlockDto) {
    await this.overrides.temporary(u.id, input.minutes);
    return this.state.refresh(u.id, u.clientType === 'ANDROID');
  }

  @Post('emergency-unlock')
  @ClientTypes('WEB', 'EXTENSION', 'ANDROID')
  @ApiOperation({
    operationId: 'enforcement_emergencyUnlock',
    summary: 'Request an audited emergency unlock',
  })
  @ZodResponse({ status: 201, type: BrowserEnforcementStateDto })
  @ApiErrors(
    'FEATURE_DISABLED',
    'ENFORCEMENT_PHRASE_MISMATCH',
    'ENFORCEMENT_UNLOCK_LIMIT',
    'VALIDATION_FAILED',
  )
  async emergency(@CurrentUser() u: User, @Body() input: EmergencyUnlockDto) {
    await this.overrides.emergency(u.id, input.phrase, u.role);
    return this.state.refresh(u.id, u.clientType === 'ANDROID');
  }

  @Post('intercepts')
  @ClientTypes('EXTENSION', 'ANDROID')
  @ApiOperation({
    operationId: 'enforcement_recordIntercepts',
    summary: 'Record deduplicated blocked navigations for your active session',
  })
  @ZodResponse({ status: 201, type: InterceptsAcceptedDto })
  @ApiErrors('FEATURE_DISABLED', 'FORBIDDEN', 'VALIDATION_FAILED')
  record(@CurrentUser() u: User, @Body() input: EnforcementInterceptsDto) {
    return this.intercepts.record(u.id, input, u.clientType);
  }

  @Post('ack')
  @HttpCode(204)
  @ClientTypes('EXTENSION', 'ANDROID')
  @ApiOperation({
    operationId: 'enforcement_ack',
    summary: 'Acknowledge state for your bound browser installation',
  })
  @ApiNoContentResponse({ description: 'Acknowledgment processed' })
  @ApiErrors('FEATURE_DISABLED', 'DEVICE_NOT_FOUND', 'VALIDATION_FAILED')
  ack(@CurrentUser() u: User, @Body() input: EnforcementAckDto) {
    return this.acks.acknowledge(u, input);
  }
}
