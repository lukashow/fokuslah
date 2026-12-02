import { Controller, Get, Header, Post, Param, Query, Req, UseInterceptors } from '@nestjs/common';
import {
  ApiBody,
  ApiCreatedResponse,
  ApiConsumes,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { createZodDto, ZodResponse } from 'nestjs-zod';
import {
  ScreenCheckUploadSchema,
  ScreenCheckMultipartSchema,
  ScreenCheckResultSchema,
  ScreenCheckHistorySchema,
  ScreenMonitoringStatusSchema,
} from '@fokuslah/schemas';
import {
  ClientTypes,
  CurrentUser,
  type CurrentUser as User,
} from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { AppException } from '../../common/errors/app.exception';
import {
  FocusSessionIdParamDto,
  SessionConnectionQueryDto,
} from '../focus-sessions/dto/focus-sessions.dto';
import { ScreenChecksService } from './screen-checks.service';
import { checkedImage } from './screen-image';
import { ScreenMultipartInterceptor, type ScreenRequest } from './screen-multipart.interceptor';

class ScreenMultipartDto extends createZodDto(ScreenCheckMultipartSchema) {}
class ScreenResultDto extends createZodDto(ScreenCheckResultSchema) {}
class ScreenHistoryDto extends createZodDto(ScreenCheckHistorySchema) {}
class ScreenStatusDto extends createZodDto(ScreenMonitoringStatusSchema) {}

@ApiTags('Screen monitoring')
@Controller()
export class ScreenChecksController {
  constructor(private readonly service: ScreenChecksService) {}
  @Post('screen-checks')
  @Header('Cache-Control', 'no-store')
  @ClientTypes('WEB')
  @ApiOperation({
    summary: 'Classify a fresh eligible host screen check',
    operationId: 'screenChecks_create',
  })
  @ApiQuery({ name: 'connectionId', required: true, type: String })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: ScreenMultipartDto, encoding: { image: { contentType: 'image/jpeg' } } })
  @ApiErrors(
    'SESSION_NOT_FOUND',
    'SESSION_NOT_HOST',
    'SESSION_NOT_IN_FOCUS',
    'SESSION_INVALID_TRANSITION',
    'MONITORING_CONSENT_REQUIRED',
    'FORBIDDEN',
    'SCREEN_IMAGE_INVALID',
    'AI_QUOTA_EXCEEDED',
    'AI_PROVIDER_UNAVAILABLE',
    'AI_INVALID_OUTPUT',
    'VALIDATION_FAILED',
  )
  @ZodResponse({ status: 201, type: ScreenResultDto })
  @ApiCreatedResponse({
    headers: {
      'X-Screen-Evidence-Revision': {
        description: 'Opaque evidence generation: only matching revisions can confirm a violation.',
        schema: { type: 'string' },
      },
    },
  })
  @UseInterceptors(ScreenMultipartInterceptor)
  async create(
    @CurrentUser() user: User,
    @Req() req: ScreenRequest,
    @Query() query: SessionConnectionQueryDto,
  ) {
    const image = checkedImage(req.file);
    const parts = ScreenCheckUploadSchema.safeParse(req.body);
    if (!parts.success) throw new AppException('VALIDATION_FAILED');
    // No image or multipart field is retained on the request while the response unwinds.
    const abort = new AbortController();
    const disconnected = () => abort.abort();
    req.res?.once('close', disconnected);
    if ((req.destroyed && !req.complete) || req.res?.destroyed) abort.abort();
    try {
      const { revision, ...result } = await this.service.check(
        user,
        query.connectionId,
        parts.data.sessionId,
        new Date(parts.data.capturedAt),
        image,
        abort.signal,
      );
      req.res?.setHeader('X-Screen-Evidence-Revision', revision);
      return result;
    } finally {
      req.res?.off('close', disconnected);
    }
  }

  @Get('focus-sessions/:id/screen-checks')
  @Header('Cache-Control', 'no-store')
  @ClientTypes('WEB', 'ANDROID')
  @ApiOperation({
    summary: 'List screen verdict metadata for your session',
    operationId: 'screenChecks_history',
  })
  @ApiErrors('SESSION_NOT_FOUND', 'VALIDATION_FAILED')
  @ZodResponse({ status: 200, type: ScreenHistoryDto })
  history(@CurrentUser() user: User, @Param() params: FocusSessionIdParamDto) {
    return this.service.history(user.id, params.id);
  }

  @Get('screen-monitoring/status')
  @Header('Cache-Control', 'no-store')
  @ClientTypes('WEB', 'ANDROID')
  @ApiOperation({
    summary: 'Get your screen check quota for today',
    operationId: 'screenMonitoring_status',
  })
  @ZodResponse({ status: 200, type: ScreenStatusDto })
  status(@CurrentUser() user: User) {
    return this.service.status(user.id);
  }
}
