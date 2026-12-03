import { Body, Controller, Get, Header, Put, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import { ZodResponse } from 'nestjs-zod';
import type { AndroidAppRuleListSchema } from '@fokuslah/schemas';
import { AndroidEnforcementGuard } from '../../common/auth/android-enforcement.guard';
import {
  ClientTypes,
  CurrentUser,
  type CurrentUser as User,
} from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { AndroidAppRuleListDto, ReplaceAndroidAppRulesDto } from './dto/enforcement.dto';
import { EnforcementPolicyService } from './enforcement-policy.service';
import { EnforcementStateService } from './enforcement-state.service';

type RuleListBody = z.input<typeof AndroidAppRuleListSchema>;

/** P1 flat Android app allowlist rules (enforcement.md §6, behind FEATURE_ENFORCEMENT). */
@ApiTags('Enforcement')
@UseGuards(AndroidEnforcementGuard)
@Controller('android-app-rules')
export class AndroidAppRulesController {
  constructor(
    private readonly policy: EnforcementPolicyService,
    private readonly state: EnforcementStateService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ClientTypes('WEB', 'ANDROID')
  @ApiOperation({
    operationId: 'androidAppRules_list',
    summary: 'List your Android app allowlist rules',
  })
  @ZodResponse({ status: 200, type: AndroidAppRuleListDto })
  @ApiErrors('FEATURE_DISABLED', 'FORBIDDEN')
  async list(@CurrentUser() u: User) {
    return (await this.policy.listAndroidRules(u.id)) as unknown as RuleListBody;
  }

  @Put()
  @ClientTypes('WEB', 'ANDROID')
  @ApiOperation({
    operationId: 'androidAppRules_replace',
    summary: 'Replace your Android app allowlist rules',
  })
  @ZodResponse({ status: 200, type: AndroidAppRuleListDto })
  @ApiErrors(
    'FEATURE_DISABLED',
    'ANDROID_RULE_LIMIT',
    'PRESET_NOT_FOUND',
    'VALIDATION_FAILED',
    'FORBIDDEN',
  )
  async replace(@CurrentUser() u: User, @Body() input: ReplaceAndroidAppRulesDto) {
    const rows = await this.policy.replaceAndroidRules(u.id, input);
    await this.state.changed(u.id);
    return rows as unknown as RuleListBody;
  }
}
