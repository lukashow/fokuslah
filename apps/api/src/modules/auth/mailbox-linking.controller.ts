import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { createZodDto, ZodResponse } from 'nestjs-zod';
import type { Request, Response } from 'express';
import type Redis from 'ioredis';
import { z } from 'zod';
import {
  MailboxLinkStartSchema,
  MailboxLinkStartResultSchema,
  MailboxPasswordConfirmSchema,
  type MailboxLinkStartInput,
} from '@fokuslah/schemas';
import { AUTH_FIREBASE_REAUTH_SECONDS, AUTH_RESEND_COOLDOWN_SECONDS } from '@fokuslah/shared';
import { Public } from '../../common/auth/public.decorator';
import { parseClientType } from '../../common/auth/client-type';
import { Clock } from '../../common/clock/clock';
import { AppException } from '../../common/errors/app.exception';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { RequestValidationPipe } from '../../common/pipes/request-validation.pipe';
import { API_ENV, type ApiEnv } from '../../config/env';
import { REDIS } from '../../infrastructure/redis/redis.module';
import { MailboxLinkingRoute } from './firebase-auth-feature.guard';
import { FirebaseLinkingRateLimit } from './auth-rate-limit.decorator';
import { generateToken, hashToken } from './auth-token.service';
import { MailboxChallengeService } from './mailbox-challenge.service';
import { beginMailboxOAuth, finishMailboxOAuth } from './mailbox-oauth';
import {
  mailboxBrowserCookie as browserCookie,
  mailboxBrowserScope,
  mailboxOpaque as opaque,
} from './mailbox-continuation';

const MailboxStartDto = Object.defineProperty(createZodDto(MailboxLinkStartSchema), 'name', {
  value: 'MailboxStartDto',
});
class MailboxStartResultDto extends createZodDto(MailboxLinkStartResultSchema) {}
const callbackPath = '/api/v1/auth/firebase/mailbox/callback/';
const callbackQuery = z.object({ state: opaque, code: z.string().min(1).max(2048).optional() });
const socialConfirmation = z.strictObject({
  method: z.enum(['google.com', 'github.com']),
  confirmation: opaque.meta({ writeOnly: true }),
});
class MailboxSocialConfirmDto extends createZodDto(socialConfirmation) {}
class MailboxPasswordConfirmDto extends createZodDto(MailboxPasswordConfirmSchema) {}
type Method = z.infer<typeof socialConfirmation>['method'];

@ApiTags('Auth')
@Controller('auth/firebase/mailbox')
export class MailboxLinkingController {
  constructor(
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly challenges: MailboxChallengeService,
    private readonly clock: Clock,
  ) {}

  @Post('start')
  @Public()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @MailboxLinkingRoute()
  @FirebaseLinkingRateLimit()
  @ApiOperation({
    operationId: 'auth_mailboxLinkStart',
    summary: 'Start mailbox-confirmed linking',
  })
  @ApiBody({ type: MailboxStartDto })
  @ZodResponse({ status: 200, type: MailboxStartResultDto })
  @ApiErrors('FEATURE_DISABLED', 'FORBIDDEN', 'RATE_LIMITED', 'VALIDATION_FAILED')
  async start(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Body(new RequestValidationPipe(MailboxLinkStartSchema)) body: MailboxLinkStartInput,
  ) {
    this.requireWeb(request);
    if (body.method === 'password') this.challenges.requirePasswordSetup();
    const parsed = opaque.safeParse(request.cookies?.[browserCookie]);
    const browser = parsed.success ? parsed.data : generateToken();
    response.cookie(browserCookie, browser, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.env.COOKIE_SECURE,
      path: mailboxBrowserScope,
      maxAge: AUTH_FIREBASE_REAUTH_SECONDS * 1000,
    });
    if (body.method === 'password') {
      // Public response timing does not depend on account eligibility or SMTP.
      void this.issue(body, browser).catch(() => undefined);
      return {};
    }
    const client = this.client(body.method);
    return {
      authorizeUrl: await beginMailboxOAuth(
        this.redis,
        body.method,
        browser,
        client.id,
        this.callbackUri(body.method),
      ),
    };
  }

  @Get('callback/:provider')
  @ApiResponse({ status: 303, description: 'Redirect to the first-party auth action page' })
  @Public()
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  @MailboxLinkingRoute()
  @FirebaseLinkingRateLimit()
  @ApiOperation({
    operationId: 'auth_mailboxOAuthCallback',
    summary: 'Verify an OAuth callback and request mailbox confirmation',
  })
  async callback(
    @Param('provider') provider: string,
    @Req() request: Request,
    @Res() response: Response,
  ) {
    const method =
      provider === 'google' ? 'google.com' : provider === 'github' ? 'github.com' : undefined;
    const query = callbackQuery.safeParse(request.query);
    const browser = opaque.safeParse(request.cookies?.[browserCookie]);
    const locale = z.enum(['en', 'ms', 'zh-CN']).safeParse(request.cookies?.NEXT_LOCALE);
    const destination = new URL(
      `/${locale.success ? locale.data : 'en'}/auth/action`,
      this.env.WEB_APP_URL,
    );
    let accepted = false;
    if (method && query.success && browser.success) {
      const identity = await finishMailboxOAuth(
        this.redis,
        { ...query.data, browser: browser.data, method },
        this.client(method),
        this.callbackUri(method),
        this.clock.now(),
      );
      if (identity) {
        await this.issue(identity, browser.data);
        accepted = true;
      }
    }
    destination.searchParams.set('mode', accepted ? 'mailboxRequested' : 'mailboxCancelled');
    response.redirect(303, destination.href);
  }

  @Post('complete-social')
  @Public()
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  @MailboxLinkingRoute()
  @FirebaseLinkingRateLimit()
  @ApiOperation({
    operationId: 'auth_mailboxLinkCompleteSocial',
    summary: 'Confirm an independently verified provider from the existing mailbox',
  })
  @ApiErrors(
    'FEATURE_DISABLED',
    'FORBIDDEN',
    'AUTH_TOKEN_INVALID',
    'AUTH_LINK_CONFLICT',
    'RATE_LIMITED',
  )
  async completeSocial(
    @Req() request: Request,
    @Body() body: MailboxSocialConfirmDto,
  ): Promise<void> {
    this.requireWeb(request);
    await this.challenges.confirmSocial(
      body.method,
      body.confirmation,
      this.resumeBrowser(request),
    );
  }

  @Post('complete-password')
  @Public()
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  @MailboxLinkingRoute()
  @FirebaseLinkingRateLimit()
  @ApiOperation({
    operationId: 'auth_mailboxLinkCompletePassword',
    summary: 'Set a first password after mailbox confirmation (local Auth Emulator)',
  })
  @ApiErrors(
    'FEATURE_DISABLED',
    'FORBIDDEN',
    'AUTH_TOKEN_INVALID',
    'AUTH_LINK_CONFLICT',
    'RATE_LIMITED',
    'VALIDATION_FAILED',
  )
  async completePassword(
    @Req() request: Request,
    @Body() body: MailboxPasswordConfirmDto,
  ): Promise<void> {
    this.requireWeb(request);
    await this.challenges.confirm(body, this.resumeBrowser(request));
  }

  private resumeBrowser(request: Request): string | undefined {
    if (request.cookies?.fk_rt || request.get('authorization')) return undefined;
    const cookie = opaque.safeParse(request.cookies?.[browserCookie]);
    return cookie.success ? cookie.data : undefined;
  }

  private async issue(target: Parameters<MailboxChallengeService['issue']>[0], browser: string) {
    const key = 'fokuslah:mailbox-send:' + hashToken(target.email.trim().toLowerCase());
    if (!(await this.redis.set(key, '1', 'EX', AUTH_RESEND_COOLDOWN_SECONDS, 'NX'))) return;
    // Delivery errors must not change the public outcome or disclose the recipient.
    await this.challenges.issue(target, browser).catch(() => undefined);
  }

  private requireWeb(request: Request) {
    if (
      request.get('origin') !== new URL(this.env.WEB_APP_URL).origin ||
      parseClientType(request.headers['x-client-type']) !== 'WEB'
    )
      throw new AppException('FORBIDDEN');
  }

  private callbackUri(method: Method) {
    return new URL(callbackPath + method.split('.')[0], this.env.WEB_APP_URL).href;
  }

  private client(method: Method) {
    const google = method === 'google.com';
    const id = google ? this.env.MAILBOX_GOOGLE_CLIENT_ID : this.env.MAILBOX_GITHUB_CLIENT_ID;
    const secret = google
      ? this.env.MAILBOX_GOOGLE_CLIENT_SECRET
      : this.env.MAILBOX_GITHUB_CLIENT_SECRET;
    if (!id || !secret) throw new AppException('FEATURE_DISABLED');
    return { id, secret };
  }
}
