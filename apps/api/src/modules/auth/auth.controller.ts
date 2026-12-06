import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import type Redis from 'ioredis';
import { z } from 'zod';
import {
  AUTH_FIREBASE_REAUTH_SECONDS,
  AUTH_REFRESH_TOKEN_TTL_DAYS,
  type AuthClientType,
} from '@fokuslah/shared';
import {
  FirebaseExchangeSchema,
  RegisterSchema,
  type FirebaseExchangeInput,
} from '@fokuslah/schemas';
import { RequestValidationPipe } from '../../common/pipes/request-validation.pipe';
import { API_ENV, type ApiEnv } from '../../config/env';
import { createZodDto, ZodResponse } from 'nestjs-zod';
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
import { FirebaseBroker } from './firebase-broker';
import { AuthService } from './auth.service';
import { EmailSignInService } from './email-sign-in.service';
import { REDIS } from '../../infrastructure/redis/redis.module';
import { generateToken, hashToken } from './auth-token.service';
import { mailboxBrowserCookie, mailboxOpaque, redeemMailboxRequest } from './mailbox-continuation';
import {
  ForgotPasswordRateLimit,
  HandoffExchangeRateLimit,
  LoginRateLimit,
  FirebaseExchangeRateLimit,
  FirebaseLinkingRateLimit,
  RefreshRateLimit,
  RegisterRateLimit,
} from './auth-rate-limit.decorator';
import { FirebaseAuthRoute, MailboxLinkingRoute } from './firebase-auth-feature.guard';
import {
  AuthHandoffExchangeDto,
  AuthHandoffIssueDto,
  AuthHandoffIssueResultDto,
  AuthResultDto,
  AuthSessionListDto,
  ExtensionLoginTokenResponseDto,
  ForgotPasswordDto,
  FirebaseDeletionProofDto,
  FirebaseExchangeDto,
  FirebaseReauthDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  ResetPasswordDto,
  VerifyEmailDto,
} from './dto/auth.dto';

const REFRESH_COOKIE = 'fk_rt';
const dayMs = 24 * 60 * 60 * 1000;
const emailBrowserCookie = 'fk_email_signin';
const emailBrowserPath = '/api/v1/auth/firebase/email';
class EmailSignInStartDto extends createZodDto(
  z.strictObject({ email: RegisterSchema.shape.email }),
) {}
class MailboxResumeDto extends createZodDto(
  z.strictObject({
    confirmation: mailboxOpaque.meta({ writeOnly: true }),
  }),
) {}

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly firebase: FirebaseBroker,
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly emailSignIn: EmailSignInService,
  ) {}

  @Post('firebase/email/start')
  @Public()
  @FirebaseAuthRoute()
  @FirebaseLinkingRateLimit()
  @HttpCode(202)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    operationId: 'auth_emailSignInStart',
    summary: 'Request a Web sign-in link by email',
  })
  @ApiErrors('FEATURE_DISABLED', 'FORBIDDEN', 'RATE_LIMITED', 'VALIDATION_FAILED')
  async startEmailSignIn(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Body() body: EmailSignInStartDto,
  ): Promise<void> {
    this.requireWebOrigin(request);
    this.emailSignIn.requireEnabled();
    const existing = mailboxOpaque.safeParse(request.cookies?.[emailBrowserCookie]);
    const browser = existing.success ? existing.data : generateToken();
    response.cookie(emailBrowserCookie, browser, {
      httpOnly: true,
      secure: this.env.COOKIE_SECURE,
      sameSite: 'lax',
      path: emailBrowserPath,
      maxAge: AUTH_FIREBASE_REAUTH_SECONDS * 1000,
    });
    void this.emailSignIn.request(body.email, browser).catch(() => undefined);
  }

  @Post('firebase/email/complete')
  @Public()
  @FirebaseAuthRoute()
  @FirebaseLinkingRateLimit()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    operationId: 'auth_emailSignInComplete',
    summary: 'Sign in with a one-time email link in the requesting browser',
  })
  @ZodResponse({ status: 200, type: AuthResultDto })
  @ApiErrors(
    'FEATURE_DISABLED',
    'FORBIDDEN',
    'AUTH_TOKEN_INVALID',
    'AUTH_INVALID_CREDENTIALS',
    'RATE_LIMITED',
  )
  async completeEmailSignIn(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Body() body: MailboxResumeDto,
  ) {
    this.requireWebOrigin(request);
    this.emailSignIn.requireEnabled();
    if (request.cookies?.[REFRESH_COOKIE] || request.get('authorization'))
      throw new AppException('FORBIDDEN');
    const browser = mailboxOpaque.safeParse(request.cookies?.[emailBrowserCookie]);
    if (!browser.success) throw new AppException('AUTH_TOKEN_INVALID');
    const proof = await this.emailSignIn.redeem(body.confirmation, browser.data);
    return this.respond(
      await this.auth.completeEmailSignIn(proof, this.client(request)),
      request,
      response,
    );
  }

  @Post('firebase/mailbox/resume')
  @Public()
  @MailboxLinkingRoute()
  @FirebaseLinkingRateLimit()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    operationId: 'auth_mailboxResume',
    summary: 'Resume a mailbox-confirmed sign-in in the initiating browser',
  })
  @ZodResponse({ status: 200, type: AuthResultDto })
  @ApiErrors(
    'FEATURE_DISABLED',
    'FORBIDDEN',
    'AUTH_TOKEN_INVALID',
    'AUTH_INVALID_CREDENTIALS',
    'RATE_LIMITED',
  )
  async resumeMailbox(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Body() body: MailboxResumeDto,
  ) {
    this.requireWebOrigin(request);
    if (!this.env.FEATURE_FIREBASE_MAILBOX_RESUME) throw new AppException('FEATURE_DISABLED');
    if (request.cookies?.[REFRESH_COOKIE] || request.get('authorization'))
      throw new AppException('FORBIDDEN');
    const browser = mailboxOpaque.safeParse(request.cookies?.[mailboxBrowserCookie]);
    if (!browser.success) throw new AppException('AUTH_TOKEN_INVALID');
    const proof = await redeemMailboxRequest(
      this.redis,
      hashToken(body.confirmation),
      browser.data,
    );
    if (!proof) throw new AppException('AUTH_TOKEN_INVALID');
    return this.respond(
      await this.auth.resumeMailboxSignIn(proof, this.client(request)),
      request,
      response,
    );
  }

  @Post('register')
  @Public()
  @RegisterRateLimit()
  @ApiOperation({ summary: 'Create an account', operationId: 'auth_register' })
  @ZodResponse({ status: 201, type: AuthResultDto })
  @ApiErrors('AUTH_EMAIL_TAKEN', 'AUTH_TERMS_OUTDATED', 'VALIDATION_FAILED', 'FEATURE_DISABLED')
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

  @Post('firebase')
  @Public()
  @FirebaseAuthRoute()
  @FirebaseExchangeRateLimit()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Exchange Firebase identity for a Web session',
    operationId: 'auth_firebase',
  })
  @ZodResponse({ status: 200, type: AuthResultDto })
  @ApiErrors(
    'FEATURE_DISABLED',
    'AUTH_INVALID_CREDENTIALS',
    'AUTH_EMAIL_NOT_VERIFIED',
    'AUTH_EMAIL_TAKEN',
    'AUTH_FIREBASE_SIGNUP_REQUIRED',
    'AUTH_TERMS_OUTDATED',
    'FORBIDDEN',
    'RATE_LIMITED',
  )
  @ApiBody({ type: FirebaseExchangeDto })
  async firebaseLogin(
    @Body(new RequestValidationPipe(FirebaseExchangeSchema)) body: FirebaseExchangeInput,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.requireWebOrigin(request);
    const identity = await this.firebase.verify(body.idToken, body.githubAccessToken);
    const result = await this.auth.exchangeFirebase(identity, body, this.client(request));
    return this.respond(result, request, response);
  }

  @Post('firebase/deletion-proof')
  @FirebaseAuthRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Confirm a Firebase identity for account deletion',
    operationId: 'auth_firebaseDeletionProof',
  })
  @ZodResponse({ status: 201, type: FirebaseDeletionProofDto })
  @ApiErrors('FEATURE_DISABLED', 'AUTH_INVALID_CREDENTIALS', 'AUTH_EMAIL_NOT_VERIFIED', 'FORBIDDEN')
  async firebaseDeletionProof(
    @Body() body: FirebaseReauthDto,
    @Req() request: Request,
    @CurrentUser() user: User,
  ) {
    this.requireWebOrigin(request);
    if (user.clientType !== 'WEB') throw new AppException('FORBIDDEN');
    const identity = await this.firebase.verify(body.idToken, body.githubAccessToken);
    const uid = await this.auth.firebaseDeletionUid(user.id, user.authSessionId, identity);
    return {
      proof: await this.firebase.issueDeletionProof(identity, uid, user.id, user.authSessionId),
    };
  }

  @Post('extension-login-token')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Issue a one-time 8-character login code for the browser extension',
    operationId: 'auth_issueExtensionLoginToken',
  })
  @ZodResponse({ status: 201, type: ExtensionLoginTokenResponseDto })
  @ApiErrors('FORBIDDEN', 'RATE_LIMITED')
  async issueExtensionLoginToken(@Req() request: Request, @CurrentUser() user: User) {
    return this.auth.issueExtensionLoginToken(user.id, user.authSessionId, this.client(request));
  }

  @Post('handoff/issue')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary:
      'Issue a one-time PKCE authorization code from a Web session for Android or Extension sign-in',
    operationId: 'auth_issueHandoff',
  })
  @ZodResponse({ status: 201, type: AuthHandoffIssueResultDto })
  @ApiErrors('AUTH_INVALID_CREDENTIALS', 'FORBIDDEN')
  async issueHandoff(
    @Body() body: AuthHandoffIssueDto,
    @Req() request: Request,
    @CurrentUser() user: User,
  ) {
    this.requireWebOrigin(request);
    if (user.clientType !== 'WEB') throw new AppException('FORBIDDEN');
    return this.auth.issueHandoff(user.id, user.authSessionId, body, this.client(request));
  }

  @Post('handoff/exchange')
  @Public()
  @HandoffExchangeRateLimit()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Exchange a one-time PKCE handoff code for an Android or Extension session',
    operationId: 'auth_exchangeHandoff',
  })
  @ZodResponse({ status: 200, type: AuthResultDto })
  @ApiErrors('AUTH_TOKEN_INVALID', 'AUTH_INVALID_CREDENTIALS', 'FORBIDDEN', 'RATE_LIMITED')
  async exchangeHandoff(
    @Body() body: AuthHandoffExchangeDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.exchangeHandoff(body, this.client(request));
    return this.respond(result, request, response);
  }

  private requireWebOrigin(request: Request) {
    if (
      request.get('origin') !== new URL(this.env.WEB_APP_URL).origin ||
      this.client(request).clientType !== 'WEB'
    )
      throw new AppException('FORBIDDEN');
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
    const result = await this.auth.refresh(token, {
      ...this.client(request),
      firstPartyCookie:
        body.refreshToken === undefined &&
        request.get('origin') === new URL(this.env.WEB_APP_URL).origin,
    });
    return this.respond(result, request, response);
  }

  @Post('logout')
  @HttpCode(204)
  // permissions.md §2: signing out is never gated (FR-AUTH-10); session
  // administration (GET/DELETE /auth/sessions) still requires ACTIVE.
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
