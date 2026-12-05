import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ZodResponse } from 'nestjs-zod';
import {
  AllowPendingDeletion,
  CurrentUser,
  type CurrentUser as User,
} from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { MeDto } from '../users/dto/users.dto';
import { AppException } from '../../common/errors/app.exception';
import { FirebaseDeletionProofDto } from '../auth/dto/auth.dto';
import { AccountService } from './account.service';
import { FirebaseAuthRoute } from '../auth/firebase-auth-feature.guard';
import { DataExportDto, DataExportIdParamDto, RequestDeletionDto } from './dto/account.dto';

/** Account deletion and data export (users.md §6, user-lifecycle UL-04/05). */
@ApiTags('Users')
@Controller('users/me')
export class AccountController {
  constructor(private readonly account: AccountService) {}

  @Post('deletion')
  @HttpCode(202)
  @ApiOperation({ summary: 'Request account deletion', operationId: 'users_requestDeletion' })
  @ZodResponse({ status: 202, type: MeDto })
  @ApiErrors('AUTH_INVALID_CREDENTIALS', 'VALIDATION_FAILED')
  requestDeletion(@CurrentUser() user: User, @Body() body: RequestDeletionDto) {
    return this.account.requestDeletion(user.id, user.authSessionId, body);
  }

  @Post('deletion/firebase')
  @FirebaseAuthRoute()
  @HttpCode(202)
  @ApiOperation({
    summary: 'Request deletion using Firebase confirmation',
    operationId: 'users_requestFirebaseDeletion',
  })
  @ZodResponse({ status: 202, type: MeDto })
  @ApiErrors('AUTH_INVALID_CREDENTIALS', 'FORBIDDEN', 'FEATURE_DISABLED', 'VALIDATION_FAILED')
  requestFirebaseDeletion(@CurrentUser() user: User, @Body() body: FirebaseDeletionProofDto) {
    if (user.clientType !== 'WEB') throw new AppException('FORBIDDEN');
    return this.account.requestFirebaseDeletion(user.id, user.authSessionId, body.proof);
  }

  @Delete('deletion')
  @AllowPendingDeletion()
  @ApiOperation({ summary: 'Cancel account deletion', operationId: 'users_cancelDeletion' })
  @ZodResponse({ status: 200, type: MeDto })
  @ApiErrors('ACCOUNT_NOT_PENDING_DELETION')
  cancelDeletion(@CurrentUser() user: User) {
    return this.account.cancelDeletion(user.id);
  }

  @Post('exports')
  @HttpCode(202)
  @ApiOperation({ summary: 'Request a data export', operationId: 'users_createExport' })
  @ZodResponse({ status: 202, type: DataExportDto })
  @ApiErrors('EXPORT_LIMIT_REACHED')
  createExport(@CurrentUser() user: User) {
    return this.account.createExport(user.id);
  }

  @Get('exports')
  @ApiOperation({ summary: 'List my data exports', operationId: 'users_listExports' })
  @ZodResponse({ status: 200, type: [DataExportDto] })
  listExports(@CurrentUser() user: User) {
    return this.account.listExports(user.id);
  }

  @Get('exports/:id/download')
  @ApiOperation({ summary: 'Download a data export', operationId: 'users_downloadExport' })
  @ApiResponse({
    status: 200,
    description: 'Decrypted JSON export',
    content: { 'application/json': { schema: { type: 'string', format: 'binary' } } },
  })
  @ApiErrors('EXPORT_NOT_FOUND', 'EXPORT_EXPIRED')
  async download(
    @CurrentUser() user: User,
    @Param() params: DataExportIdParamDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const { data, filename } = await this.account.downloadExport(user.id, params.id);
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    return new StreamableFile(data);
  }
}
