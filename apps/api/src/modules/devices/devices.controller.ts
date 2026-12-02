import { Body, Controller, Get, Header, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { BrowserEnforcementGuard } from '../../common/auth/browser-enforcement.guard';
import {
  ClientTypes,
  CurrentUser,
  type CurrentUser as User,
} from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { BrowserInstallationsDto, DeviceDto, RegisterDeviceDto } from './dto/device.dto';
import { DevicesService } from './devices.service';

@ApiTags('Devices')
@Controller('devices')
export class DevicesController {
  constructor(private readonly devices: DevicesService) {}

  @Get('browser-installations')
  @UseGuards(BrowserEnforcementGuard)
  @ClientTypes('WEB')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    operationId: 'devices_browserInstallations',
    summary: 'List your non-revoked browser registrations, not live presence',
  })
  @ZodResponse({ status: 200, type: BrowserInstallationsDto })
  @ApiErrors('FEATURE_DISABLED', 'FORBIDDEN', 'UNAUTHENTICATED')
  installations(@CurrentUser() user: User) {
    return this.devices.browserInstallations(user.id);
  }

  @Post()
  @UseGuards(BrowserEnforcementGuard)
  @ClientTypes('EXTENSION', 'ANDROID')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    operationId: 'devices_register',
    summary: 'Register the authenticated browser installation',
  })
  @ZodResponse({ status: 201, type: DeviceDto })
  @ApiErrors(
    'FEATURE_DISABLED',
    'FORBIDDEN',
    'UNAUTHENTICATED',
    'VALIDATION_FAILED',
    'DEVICE_LIMIT',
    'DEVICE_NOT_FOUND',
    'CONFLICT',
  )
  register(@CurrentUser() user: User, @Body() input: RegisterDeviceDto) {
    return this.devices.register(user, input);
  }
}
