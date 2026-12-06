import { Body, Controller, Header, HttpCode, Inject, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { ZodResponse } from 'nestjs-zod';
import { CurrentUser, type CurrentUser as Owner } from '../../common/auth/current-user.decorator';
import { parseClientType } from '../../common/auth/client-type';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { AppException } from '../../common/errors/app.exception';
import { API_ENV, type ApiEnv } from '../../config/env';
import {
  FirebaseLinkAttemptDto,
  FirebaseLinkCompleteDto,
  FirebaseLinkMethodsDto,
  FirebaseLinkStartDto,
} from './dto/auth.dto';
import { FirebaseLinkingRoute } from './firebase-auth-feature.guard';
import { FirebaseLinkingRateLimit } from './auth-rate-limit.decorator';
import { FirebaseLinkingService } from './firebase-linking.service';

@ApiTags('Auth')
@Controller('auth/firebase/linking')
export class FirebaseLinkingController {
  constructor(
    private readonly linking: FirebaseLinkingService,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  @Post('methods')
  @FirebaseLinkingRoute()
  @Header('Cache-Control', 'no-store')
  @HttpCode(200)
  @ApiOperation({
    summary: 'List the owner’s sign-in methods',
    operationId: 'auth_firebaseLinkMethods',
  })
  @ZodResponse({ status: 200, type: FirebaseLinkMethodsDto })
  @ApiErrors('FEATURE_DISABLED', 'FORBIDDEN', 'AUTH_INVALID_CREDENTIALS')
  methods(@CurrentUser() owner: Owner, @Req() request: Request) {
    this.requireWeb(owner, request);
    return this.linking.methods(owner);
  }

  @Post('start')
  @FirebaseLinkingRoute()
  @Header('Cache-Control', 'no-store')
  @FirebaseLinkingRateLimit()
  @ApiOperation({
    summary: 'Prove the original sign-in and start linking',
    operationId: 'auth_firebaseLinkStart',
  })
  @ZodResponse({ status: 201, type: FirebaseLinkAttemptDto })
  @ApiErrors(
    'FEATURE_DISABLED',
    'FORBIDDEN',
    'AUTH_INVALID_CREDENTIALS',
    'AUTH_EMAIL_NOT_VERIFIED',
    'AUTH_LINK_CONFLICT',
    'RATE_LIMITED',
  )
  start(@CurrentUser() owner: Owner, @Req() request: Request, @Body() body: FirebaseLinkStartDto) {
    this.requireWeb(owner, request);
    return this.linking.start(owner, body);
  }

  @Post('complete')
  @FirebaseLinkingRoute()
  @Header('Cache-Control', 'no-store')
  @FirebaseLinkingRateLimit()
  @HttpCode(204)
  @ApiOperation({
    summary: 'Complete an owner-approved sign-in method link',
    operationId: 'auth_firebaseLinkComplete',
  })
  @ApiErrors(
    'FEATURE_DISABLED',
    'FORBIDDEN',
    'AUTH_TOKEN_INVALID',
    'AUTH_INVALID_CREDENTIALS',
    'AUTH_EMAIL_NOT_VERIFIED',
    'AUTH_LINK_CONFLICT',
    'RATE_LIMITED',
  )
  complete(
    @CurrentUser() owner: Owner,
    @Req() request: Request,
    @Body() body: FirebaseLinkCompleteDto,
  ) {
    this.requireWeb(owner, request);
    return this.linking.complete(owner, body);
  }

  private requireWeb(owner: Owner, request: Request) {
    if (
      owner.clientType !== 'WEB' ||
      parseClientType(request.headers['x-client-type']) !== 'WEB' ||
      request.get('origin') !== new URL(this.env.WEB_APP_URL).origin
    )
      throw new AppException('FORBIDDEN');
  }
}
