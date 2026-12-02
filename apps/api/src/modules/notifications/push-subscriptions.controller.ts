import { Controller, Delete, Get, Headers, HttpCode, Param, Post, Body } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { CurrentUser, type CurrentUser as User } from '../../common/auth/current-user.decorator';
import { Public } from '../../common/auth/public.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { PushSubscriptionsService } from './push-subscriptions.service';
import {
  CreatePushSubscriptionDto,
  NotificationIdParamDto,
  PushSubscriptionCreatedDto,
  VapidPublicKeyDto,
} from './dto/notifications.dto';

/** FR-NTF-03: Web Push subscription management. */
@ApiTags('Notifications')
@Controller('push-subscriptions')
export class PushSubscriptionsController {
  constructor(private readonly subscriptions: PushSubscriptionsService) {}

  @Post()
  @ApiOperation({
    summary: 'Register or refresh a Web Push subscription',
    operationId: 'push_subscriptions_create',
  })
  @ZodResponse({ status: 201, type: PushSubscriptionCreatedDto })
  @ApiErrors('VALIDATION_FAILED')
  async create(
    @CurrentUser() user: User,
    @Body() body: CreatePushSubscriptionDto,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.subscriptions.create(user.id, body, userAgent ?? 'unknown');
  }

  @Get('vapid-public-key')
  @Public()
  @ApiOperation({
    summary: 'Read the VAPID public key',
    operationId: 'push_subscriptions_vapidPublicKey',
  })
  @ZodResponse({ status: 200, type: VapidPublicKeyDto })
  @ApiErrors('FEATURE_DISABLED')
  vapidPublicKey() {
    return this.subscriptions.vapidPublicKey();
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Remove a Web Push subscription',
    operationId: 'push_subscriptions_delete',
  })
  @ApiErrors('PUSH_SUBSCRIPTION_NOT_FOUND')
  async remove(@CurrentUser() user: User, @Param() params: NotificationIdParamDto): Promise<void> {
    await this.subscriptions.remove(user.id, params.id);
  }
}
