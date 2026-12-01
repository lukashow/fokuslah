import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { AUTH_REFRESH_TOKEN_TTL_DAYS, type AuthClientType } from '@fokuslah/shared';
import { API_ENV, type ApiEnv } from '../../config/env';
import { ZodResponse } from 'nestjs-zod';
import { Public } from '../../common/auth/public.decorator';
import {
  AllowPendingDeletion,
  AllowUnverified,
  CurrentUser,
  type CurrentUser as User,
} from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { AppException } from '../../common/errors/app.exception';
import { parseClientType } from '../../common/auth/client-type';
import { AuthService } from './auth.service';
import {
  ForgotPasswordRateLimit,
  LoginRateLimit,
  RefreshRateLimit,
  RegisterRateLimit,
} from './auth-rate-limit.decorator';
import {
  AuthResultDto,
  AuthSessionListDto,
  ForgotPasswordDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  ResetPasswordDto,
  VerifyEmailDto,
} from './dto/auth.dto';

const REFRESH_COOKIE = 'fk_rt';
const dayMs = 24 * 60 * 60 * 1000;

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  @Post('register')
  @Public()
  @RegisterRateLimit()
  @ApiOperation({ summary: 'Create an account', operationId: 'auth_register' })
  @ZodResponse({ status: 201, type: AuthResultDto })
  @ApiErrors('AUTH_EMAIL_TAKEN', 'AUTH_TERMS_OUTDATED', 'VALIDATION_FAILED')
  async register(
    @Body() body: RegisterDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.register(
      {
        email: body.email,
        displayName: body.displayName,
        password: body.password,
        termsVersion: body.termsVersion,
        timezone: body.timezone ?? 'Asia/Kuala_Lumpur',
        locale: body.locale,
      },
      this.client(request),
    );
    return this.respond(result, request, response);
  }

  @Post('login')
  @Public()
  @LoginRateLimit()
  @ApiOperation({ summary: 'Sign in', operationId: 'auth_login' })
  @ZodResponse({ status: 200, type: AuthResultDto })
  @ApiErrors('AUTH_INVALID_CREDENTIALS')
  async login(
    @Body() body: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.login(
      { email: body.email, password: body.password },
      this.client(request),
    );
    return this.respond(result, request, response);
  }

  @Post('refresh')
  @Public()
  @RefreshRateLimit()
  @ApiOperation({ summary: 'Rotate tokens', operationId: 'auth_refresh' })
  @ZodResponse({ status: 200, type: AuthResultDto })
  @ApiErrors('AUTH_REFRESH_INVALID', 'AUTH_REFRESH_REUSED')
  async refresh(
    @Body() body: RefreshTokenDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    // Web sends the httpOnly cookie; other clients send the body (FR-AUTH-08).
    const token = body.refreshToken ?? request.cookies?.[REFRESH_COOKIE];
    if (typeof token !== 'string' || !token) throw new AppException('AUTH_REFRESH_INVALID');
    const result = await this.auth.refresh(token, this.client(request));
    return this.respond(result, request, response);
  }

  @Post('logout')
  @HttpCode(204)
  // permissions.md §2 allows every auth endpoint for unverified and
  // pending-deletion accounts; signing out must never be gated (FR-AUTH-10).
  @AllowUnverified()
  @AllowPendingDeletion()
  @ApiOperation({ summary: 'Sign out this session', operationId: 'auth_logout' })
  async logout(@CurrentUser() user: User): Promise<void> {
    await this.auth.logout(user.authSessionId);
  }

  @Post('logout-all')
  @HttpCode(204)
  @AllowUnverified()
  @AllowPendingDeletion()
  @ApiOperation({ summary: 'Sign out every session', operationId: 'auth_logoutAll' })
  async logoutAll(@CurrentUser() user: User): Promise<void> {
    await this.auth.logoutAll(user.id);
  }

  @Post('verify-email')
  @Public()
  @ApiOperation({ summary: 'Confirm an email verification link', operationId: 'auth_verifyEmail' })
  @ZodResponse({ status: 200, type: AuthResultDto })
  @ApiErrors('AUTH_TOKEN_INVALID', 'AUTH_ALREADY_VERIFIED')
  async verifyEmail(
    @Body() body: VerifyEmailDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.verifyEmail(body.token, this.client(request));
    return this.respond(result, request, response);
  }

  @Post('resend-verification')
  @AllowUnverified()
  @HttpCode(202)
  @ApiOperation({
    summary: 'Resend the verification email',
    operationId: 'auth_resendVerification',
  })
  @ApiErrors('AUTH_ALREADY_VERIFIED', 'RATE_LIMITED')
  async resendVerification(@CurrentUser() user: User): Promise<void> {
    await this.auth.resendVerification(user.id);
  }

  @Post('forgot-password')
  @Public()
  @ForgotPasswordRateLimit()
  @HttpCode(202)
  @ApiOperation({ summary: 'Request a password reset', operationId: 'auth_forgotPassword' })
  @ApiErrors('RATE_LIMITED')
  async forgotPassword(@Body() body: ForgotPasswordDto): Promise<void> {
    await this.auth.forgotPassword(body.email);
  }

  @Post('reset-password')
  @Public()
  @HttpCode(204)
  @ApiOperation({ summary: 'Set a new password', operationId: 'auth_resetPassword' })
  @ApiErrors('AUTH_TOKEN_INVALID')
  async resetPassword(@Body() body: ResetPasswordDto): Promise<void> {
    await this.auth.resetPassword(body.token, body.password);
  }

  @Get('sessions')
  @ApiOperation({ summary: 'List active sessions', operationId: 'auth_listSessions' })
  @ZodResponse({ status: 200, type: AuthSessionListDto })
  async listSessions(@CurrentUser() user: User) {
    return this.auth.listSessions(user.id, user.authSessionId);
  }

  @Delete('sessions/:id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Revoke one session', operationId: 'auth_revokeSession' })
  @ApiErrors('AUTH_SESSION_NOT_FOUND')
  async revokeSession(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Req() request: Request,
  ): Promise<void> {
    // Ownership is enforced in the repository query (permissions.md §3).
    await this.auth.revokeSessionById(user.id, id);
    void request;
  }

  private client(request: Request): {
    clientType: AuthClientType;
    ip?: string;
    userAgent?: string;
  } {
    const header = request.headers['x-client-type'];
    const clientType = parseClientType(header);
    const ip = request.ip;
    const userAgent =
      typeof request.headers['user-agent'] === 'string' ? request.headers['user-agent'] : undefined;
    return { clientType, ip, userAgent };
  }

  /** FR-AUTH-08: web keeps the refresh token in an httpOnly cookie; others get it in the body. */
  private respond(
    result: Awaited<ReturnType<AuthService['login']>>,
    request: Request,
    response: Response,
  ) {
    const isWeb = this.client(request).clientType === 'WEB';
    if (isWeb) {
      response.cookie(REFRESH_COOKIE, result.refreshToken, {
        httpOnly: true,
        secure: this.env.COOKIE_SECURE,
        sameSite: 'lax',
        path: '/api/v1/auth',
        maxAge: AUTH_REFRESH_TOKEN_TTL_DAYS * dayMs,
      });
      response.cookie('fk_auth', '1', { httpOnly: false, path: '/' });
      const { refreshToken: _drop, expiresAt: _exp, ...body } = result;
      return body;
    }
    const { expiresAt: _expiry, ...body } = result;
    return { ...body, refreshToken: result.refreshToken };
  }
}
