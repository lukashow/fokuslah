import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import type { z } from 'zod';
import type { MediaAssetSchema } from '@fokuslah/schemas';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { AmbienceService } from './ambience.service';
import { MediaAssetDto, MediaAssetQueryDto } from './dto/ambience.dto';

type MediaAssetBody = z.input<typeof MediaAssetSchema>;

@ApiTags('Ambience')
@Controller('media-assets')
export class AmbienceController {
  constructor(private readonly ambience: AmbienceService) {}

  @Get()
  @ApiOperation({ summary: 'List the active media catalog', operationId: 'media_assets_list' })
  @ZodResponse({ status: 200, type: [MediaAssetDto] })
  @ApiErrors('VALIDATION_FAILED')
  async list(@Query() query: MediaAssetQueryDto) {
    return (await this.ambience.listMedia(query)) as unknown as MediaAssetBody[];
  }
}
