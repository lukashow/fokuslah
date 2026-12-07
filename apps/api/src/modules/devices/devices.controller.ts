import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { RegisterDeviceInput } from '@fokuslah/schemas';
import { ZodResponse } from 'nestjs-zod';
import { BrowserEnforcementGuard } from '../../common/auth/browser-enforcement.guard';
import {
  ClientTypes,
  CurrentUser,
  type CurrentUser as User,
} from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import {
  BrowserInstallationsDto,
  DeviceDto,
  DeviceListDto,
  RegisterDeviceDto,
  UpdateDeviceDto,
} from './dto/device.dto';
import { DevicesService } from './devices.service';
import { DevicePresenceService } from './device-presence.service';

@ApiTags('Devices')
@Controller('devices')
export class DevicesController {
  constructor(
    private readonly devices: DevicesService,
    private readonly presence: DevicePresenceService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    operationId: 'devices_list',
    summary: 'List your devices with online presence',
  })
  @ZodResponse({ status: 200, type: DeviceListDto })
  async list(@CurrentUser() user: User) {
    const onlineIds = await this.presence.onlineDeviceIds(user.id);
    return this.devices.list(user.id, onlineIds);
  }

  @Get('browser-installations')
  @UseGuards(BrowserEnforcementGuard)
  @ClientTypes('WEB')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    operationId: 'devices_browserInstallations',
    summary: 'List your non-revoked browser registrations with live presence',
  })
  @ZodResponse({ status: 200, type: BrowserInstallationsDto })
  @ApiErrors('FEATURE_DISABLED', 'FORBIDDEN', 'UNAUTHENTICATED')
  installations(@CurrentUser() user: User) {
    return this.devices.browserInstallations(user.id);
  }

  @Post()
  @ClientTypes('EXTENSION', 'ANDROID')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    operationId: 'devices_register',
    summary: 'Register this installation as a device',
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
  @ApiHeader({
    name: 'X-Fokuslah-App-Blocking',
    required: false,
    description: 'Android build app-blocking support: 1 or 0. Not a permission grant.',
  })
  register(
    @CurrentUser() user: User,
    @Body() input: RegisterDeviceDto,
    @Headers('x-fokuslah-app-blocking') appBlocking: string | undefined,
  ) {
    const androidBlocking = appBlocking === '1' ? true : appBlocking === '0' ? false : undefined;
    return this.devices.register(user, input as unknown as RegisterDeviceInput, androidBlocking);
  }

  @Patch(':id')
  @ClientTypes('EXTENSION', 'ANDROID')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    operationId: 'devices_update',
    summary: 'Update a device (name, fcmToken, appVersion)',
  })
  @ZodResponse({ status: 200, type: DeviceDto })
  @ApiErrors('DEVICE_NOT_FOUND', 'VALIDATION_FAILED')
  update(@CurrentUser() user: User, @Param('id') id: string, @Body() input: UpdateDeviceDto) {
    return this.devices.update(user.id, id, input);
  }

  @Delete(':id')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    operationId: 'devices_remove',
    summary: 'Revoke and disconnect a device (FR-DEV-07)',
  })
  @ApiErrors('DEVICE_NOT_FOUND')
  remove(@CurrentUser() user: User, @Param('id') id: string) {
    return this.devices.remove(user.id, id);
  }
}
