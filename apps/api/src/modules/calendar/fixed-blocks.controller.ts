import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ZodResponse } from 'nestjs-zod';
import type { z } from 'zod';
import {
  FIXED_COMMITMENT_UPLOAD_MAX_BYTES,
  FIXED_COMMITMENT_UPLOAD_MAX_FILES,
} from '@fokuslah/shared';
import type { FixedBlockListSchema, FixedBlockSchema } from '@fokuslah/schemas';
import { CurrentUser, type CurrentUser as User } from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { CalendarService } from './calendar.service';
import {
  FixedCommitmentExtractionService,
  type FixedCommitmentUpload,
} from './fixed-commitment-extraction.service';
import {
  CalendarIdParamDto,
  CreateFixedBlockDto,
  FixedBlockDto,
  FixedBlockListDto,
  FixedCommitmentExtractionResponseDto,
  UpdateFixedBlockDto,
} from './dto/calendar.dto';

type FixedBlockBody = z.input<typeof FixedBlockSchema>;
type FixedBlockListBody = z.input<typeof FixedBlockListSchema>;

/** Recurring fixed commitments such as sleep or classes (FR-CAL-04). */
@ApiTags('Calendar')
@Controller('fixed-blocks')
export class FixedBlocksController {
  constructor(
    private readonly calendar: CalendarService,
    private readonly extraction: FixedCommitmentExtractionService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List fixed blocks', operationId: 'fixed_blocks_list' })
  @ZodResponse({ status: 200, type: FixedBlockListDto })
  async list(@CurrentUser() user: User) {
    return (await this.calendar.listFixedBlocks(user.id)) as unknown as FixedBlockListBody;
  }

  @Post('extract')
  @HttpCode(200)
  @UseInterceptors(
    FilesInterceptor('files', FIXED_COMMITMENT_UPLOAD_MAX_FILES, {
      limits: {
        fileSize: FIXED_COMMITMENT_UPLOAD_MAX_BYTES,
        files: FIXED_COMMITMENT_UPLOAD_MAX_FILES,
      },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['files'],
      properties: {
        files: {
          type: 'array',
          maxItems: FIXED_COMMITMENT_UPLOAD_MAX_FILES,
          items: { type: 'string', format: 'binary' },
        },
      },
    },
  })
  @ApiOperation({
    summary: 'Extract fixed commitments from documents',
    operationId: 'fixed_blocks_extract',
  })
  @ZodResponse({ status: 200, type: FixedCommitmentExtractionResponseDto })
  @ApiErrors(
    'FIXED_EXTRACTION_LIMIT',
    'DOCUMENT_TOO_LARGE',
    'DOCUMENT_TYPE_UNSUPPORTED',
    'AI_PROVIDER_UNAVAILABLE',
    'AI_INVALID_OUTPUT',
    'VALIDATION_FAILED',
  )
  async extract(
    @CurrentUser() user: User,
    @UploadedFiles() files: FixedCommitmentUpload[] | undefined,
  ) {
    return this.extraction.extract(user.id, files ?? []);
  }

  @Post()
  @ApiOperation({ summary: 'Create a fixed block', operationId: 'fixed_blocks_create' })
  @ZodResponse({ status: 201, type: FixedBlockDto })
  @ApiErrors('FIXED_BLOCK_LIMIT', 'VALIDATION_FAILED')
  async create(@CurrentUser() user: User, @Body() body: CreateFixedBlockDto) {
    return (await this.calendar.createFixedBlock(user.id, body)) as unknown as FixedBlockBody;
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a fixed block', operationId: 'fixed_blocks_update' })
  @ZodResponse({ status: 200, type: FixedBlockDto })
  @ApiErrors('FIXED_BLOCK_NOT_FOUND', 'VALIDATION_FAILED')
  async update(
    @CurrentUser() user: User,
    @Param() params: CalendarIdParamDto,
    @Body() body: UpdateFixedBlockDto,
  ) {
    return (await this.calendar.updateFixedBlock(
      user.id,
      params.id,
      body,
    )) as unknown as FixedBlockBody;
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a fixed block', operationId: 'fixed_blocks_delete' })
  @ApiErrors('FIXED_BLOCK_NOT_FOUND')
  async remove(@CurrentUser() user: User, @Param() params: CalendarIdParamDto): Promise<void> {
    await this.calendar.deleteFixedBlock(user.id, params.id);
  }
}
