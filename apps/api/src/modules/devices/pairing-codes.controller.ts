import { Body, Controller, Header, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import { ZodResponse } from 'nestjs-zod';
import type { DeviceSchema, PairingCodeResultSchema } from '@fokuslah/schemas';
import { AndroidEnforcementGuard } from '../../common/auth/android-enforcement.guard';
import {
  ClientTypes,
  CurrentUser,
  type CurrentUser as User,
} from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { DeviceDto } from './dto/device.dto';
import {
  ClaimPairingCodeDto,
  CreatePairingCodeDto,
  PairingCodeResultDto,
} from './dto/pairing-code.dto';
import { PairingClaimRateLimit } from './pairing-rate-limit.decorator';
import { PairingCodesService } from './pairing-codes.service';

type PairingCodeBody = z.input<typeof PairingCodeResultSchema>;
type DeviceBody = z.input<typeof DeviceSchema>;

/** Manual Android lockdown pairing codes (device-pairing.md §6, behind FEATURE_ENFORCEMENT). */
@ApiTags('Devices')
@UseGuards(AndroidEnforcementGuard)
@Controller('pairing-codes')
export class PairingCodesController {
  constructor(private readonly pairingCodes: PairingCodesService) {}

  @Post()
  @ClientTypes('WEB')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    operationId: 'pairingCodes_create',
    summary: 'Create a short-lived ANDROID_LOCKDOWN pairing code',
  })
  @ZodResponse({ status: 201, type: PairingCodeResultDto })
  @ApiErrors('SESSION_NOT_FOUND', 'FEATURE_DISABLED', 'VALIDATION_FAILED', 'FORBIDDEN')
  async create(@CurrentUser() user: User, @Body() input: CreatePairingCodeDto) {
    return (await this.pairingCodes.create(user, input)) as unknown as PairingCodeBody;
  }

  @Post('claim')
  @HttpCode(200)
  @ClientTypes('ANDROID')
  @PairingClaimRateLimit()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    operationId: 'pairingCodes_claim',
    summary: 'Claim an ANDROID_LOCKDOWN code and trigger immediate enforcement sync',
  })
  @ZodResponse({ status: 200, type: DeviceDto })
  @ApiErrors(
    'FEATURE_DISABLED',
    'PAIRING_CODE_INVALID',
    'PAIRING_ACCOUNT_MISMATCH',
    'DEVICE_NOT_FOUND',
    'RATE_LIMITED',
    'FORBIDDEN',
  )
  async claim(@CurrentUser() user: User, @Body() input: ClaimPairingCodeDto) {
    return (await this.pairingCodes.claim(user, input)) as unknown as DeviceBody;
  }
}
