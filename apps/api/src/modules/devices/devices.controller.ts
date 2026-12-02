import { Body, Controller, Header, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { BrowserEnforcementGuard } from '../../common/auth/browser-enforcement.guard';
import {
  ClientTypes,
  CurrentUser,
  type CurrentUser as User,
} from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { DeviceDto, RegisterDeviceDto } from './dto/device.dto';
import { DevicesService } from './devices.service';

@ApiTags('Devices')
@Controller('devices')
export class DevicesController {
  constructor(private readonly devices: DevicesService) {}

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
