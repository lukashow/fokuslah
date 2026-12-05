import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { AppException } from '../../common/errors/app.exception';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import {
  AllowPendingDeletion,
  AllowUnverified,
  CurrentUser,
  type CurrentUser as User,
} from '../../common/auth/current-user.decorator';
import { UsersService } from './users.service';
import {
  ChangePasswordDto,
  ConsentDto,
  ConsentTypeParamDto,
  GoalsDto,
  MeDto,
  OnboardingStepDto,
  UpdateGoalsDto,
  UpdateMeDto,
  UpdatePreferencesDto,
  UserPreferencesDto,
} from './dto/users.dto';

/** Signed-in user profile, preferences, goals and onboarding (users.md §6). */
@ApiTags('Users')
@Controller('users/me')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @AllowUnverified()
  @AllowPendingDeletion()
  @ApiOperation({ summary: 'Get my profile', operationId: 'users_me' })
  @ZodResponse({ status: 200, type: MeDto })
  me(@CurrentUser() user: User) {
    return this.users.me(user.id);
  }

  @Patch()
  @ApiOperation({ summary: 'Update my profile', operationId: 'users_updateMe' })
  @ZodResponse({ status: 200, type: MeDto })
  @ApiErrors('VALIDATION_FAILED')
  updateMe(@CurrentUser() user: User, @Body() body: UpdateMeDto) {
    return this.users.updateMe(user.id, body);
  }

  @Get('preferences')
  @ApiOperation({ summary: 'Get my preferences', operationId: 'users_getPreferences' })
  @ZodResponse({ status: 200, type: UserPreferencesDto })
  preferences(@CurrentUser() user: User) {
    return this.users.preferences(user.id);
  }

  @Patch('preferences')
  @AllowUnverified()
  @ApiOperation({ summary: 'Update my preferences', operationId: 'users_updatePreferences' })
  @ZodResponse({ status: 200, type: UserPreferencesDto })
  @ApiErrors('VALIDATION_FAILED', 'AUTH_EMAIL_NOT_VERIFIED')
  updatePreferences(@CurrentUser() user: User, @Body() body: UpdatePreferencesDto) {
    // permissions.md §2: an unverified account may change only presentation fields.
    this.assertUnverifiedAllowed(user, Object.keys(body));
    return this.users.updatePreferences(user.id, body);
  }

  @Get('goals')
  @ApiOperation({ summary: 'Get my goals', operationId: 'users_getGoals' })
  @ZodResponse({ status: 200, type: GoalsDto })
  goals(@CurrentUser() user: User) {
    return this.users.goals(user.id);
  }

  @Patch('onboarding')
  @ApiOperation({ summary: 'Advance onboarding', operationId: 'users_onboarding' })
  @ZodResponse({ status: 200, type: MeDto })
  @ApiErrors('VALIDATION_FAILED')
  onboarding(@CurrentUser() user: User, @Body() body: OnboardingStepDto) {
    return this.users.onboarding(user.id, body);
  }

  @Delete('onboarding')
  @ApiOperation({ summary: 'Reset onboarding', operationId: 'users_resetOnboarding' })
  @ZodResponse({ status: 200, type: MeDto })
  onboardingReset(@CurrentUser() user: User) {
    return this.users.resetOnboarding(user.id);
  }

  @Put('goals')
  @ApiOperation({ summary: 'Replace my goals', operationId: 'users_replaceGoals' })
  @ZodResponse({ status: 200, type: GoalsDto })
  @ApiErrors('VALIDATION_FAILED')
  replaceGoals(@CurrentUser() user: User, @Body() body: UpdateGoalsDto) {
    return this.users.replaceGoals(user.id, body);
  }

  @Post('consents')
  @HttpCode(204)
  @ApiOperation({ summary: 'Record a consent', operationId: 'users_setConsent' })
  async setConsent(@CurrentUser() user: User, @Body() body: ConsentDto): Promise<void> {
    await this.users.setConsent(user.id, body.type);
  }

  @Delete('consents/:type')
  @HttpCode(204)
  @ApiOperation({ summary: 'Revoke a consent', operationId: 'users_clearConsent' })
  async clearConsent(
    @CurrentUser() user: User,
    @Param() params: ConsentTypeParamDto,
  ): Promise<void> {
    await this.users.clearConsent(user.id, params.type);
  }

  @Post('password')
  @HttpCode(204)
  @ApiOperation({ summary: 'Change my password', operationId: 'users_changePassword' })
  @ApiErrors('AUTH_INVALID_CREDENTIALS', 'VALIDATION_FAILED')
  async changePassword(@CurrentUser() user: User, @Body() body: ChangePasswordDto): Promise<void> {
    await this.users.changePassword(
      user.id,
      user.authSessionId,
      body.currentPassword,
      body.newPassword,
    );
  }

  private assertUnverifiedAllowed(user: User, keys: string[]): void {
    if (user.status !== 'PENDING_VERIFICATION') return;
    const allowed = new Set<string>(['locale', 'theme', 'timezone']);
    if (keys.some((key) => !allowed.has(key))) {
      throw new AppException('AUTH_EMAIL_NOT_VERIFIED');
    }
  }
}
