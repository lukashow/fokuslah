import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { CurrentUser, type CurrentUser as User } from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { NotificationsService } from './notifications.service';
import {
  NotificationIdParamDto,
  NotificationListDto,
  NotificationListQueryDto,
  UnreadCountDto,
} from './dto/notifications.dto';

/** In-app notification center API (notifications.md §6). All routes require ACTIVE. */
@ApiTags('Notifications')
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'List notifications', operationId: 'notifications_list' })
  @ZodResponse({ status: 200, type: NotificationListDto })
  list(@CurrentUser() user: User, @Query() query: NotificationListQueryDto) {
    return this.notifications.list(user.id, {
      page: query.page,
      limit: query.limit,
      unreadOnly: query.unreadOnly ?? false,
    });
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Unread notification count', operationId: 'notifications_unreadCount' })
  @ZodResponse({ status: 200, type: UnreadCountDto })
  async unreadCount(@CurrentUser() user: User): Promise<{ count: number }> {
    return { count: await this.notifications.unreadCount(user.id) };
  }

  @Post('read-all')
  @HttpCode(204)
  @ApiOperation({ summary: 'Mark every notification read', operationId: 'notifications_readAll' })
  async readAll(@CurrentUser() user: User): Promise<void> {
    await this.notifications.markAllRead(user.id);
  }

  @Post(':id/read')
  @HttpCode(204)
  @ApiOperation({ summary: 'Mark one notification read', operationId: 'notifications_read' })
  @ApiErrors('NOTIFICATION_NOT_FOUND')
  async read(@CurrentUser() user: User, @Param() params: NotificationIdParamDto): Promise<void> {
    await this.notifications.markRead(user.id, params.id);
  }
}
