import { Body, Controller, Delete, HttpCode, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import { ZodResponse } from 'nestjs-zod';
import type { CompanionClaimResultSchema, CompanionOfferSchema } from '@fokuslah/schemas';
import {
  ClientTypes,
  CurrentUser,
  type CurrentUser as User,
} from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { CompanionService } from './companion.service';
import {
  CompanionClaimResultDto,
  CompanionOfferDto,
  CompanionOfferIdParamDto,
  CreateCompanionOfferDto,
} from './dto/companion.dto';

type OfferBody = z.input<typeof CompanionOfferSchema>;
type ClaimBody = z.input<typeof CompanionClaimResultSchema>;

/** Companion Offers (device-pairing FR-DEV-09/10, BR-PAIR-06). */
@ApiTags('Devices')
@Controller('companion-offers')
export class CompanionOffersController {
  constructor(private readonly companions: CompanionService) {}

  @Post()
  @ClientTypes('WEB')
  @ApiOperation({
    summary: 'Offer the phone camera to Android devices',
    operationId: 'companionOffers_create',
  })
  @ZodResponse({ status: 201, type: CompanionOfferDto })
  @ApiErrors('SESSION_NOT_FOUND', 'VALIDATION_FAILED', 'FORBIDDEN')
  async create(@CurrentUser() user: User, @Body() body: CreateCompanionOfferDto) {
    return (await this.companions.createOffer(user, body)) as unknown as OfferBody;
  }

  @Post(':id/accept')
  @ClientTypes('ANDROID')
  @ApiOperation({
    summary: 'Accept an offer as the camera companion',
    operationId: 'companionOffers_accept',
  })
  @ZodResponse({ status: 201, type: CompanionClaimResultDto })
  @ApiErrors('FORBIDDEN', 'COMPANION_OFFER_NOT_FOUND', 'COMPANION_OFFER_CLOSED')
  async accept(@CurrentUser() user: User, @Param() params: CompanionOfferIdParamDto) {
    return (await this.companions.acceptOffer(user, params.id)) as unknown as ClaimBody;
  }

  @Delete(':id')
  @HttpCode(204)
  @ClientTypes('WEB')
  @ApiOperation({ summary: 'Cancel an open offer', operationId: 'companionOffers_cancel' })
  @ApiErrors('COMPANION_OFFER_NOT_FOUND', 'FORBIDDEN')
  async cancel(@CurrentUser() user: User, @Param() params: CompanionOfferIdParamDto) {
    await this.companions.cancelOffer(user, params.id);
  }
}
