import {
  BrowserInstallationsSchema,
  DeviceSchema,
  DeviceWithPresenceSchema,
  RegisterDeviceSchema,
  UpdateDeviceSchema,
} from '@fokuslah/schemas';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export class RegisterDeviceDto extends createZodDto(RegisterDeviceSchema) {}
export class UpdateDeviceDto extends createZodDto(UpdateDeviceSchema) {}
export class DeviceDto extends createZodDto(DeviceSchema) {}
export class DeviceWithPresenceDto extends createZodDto(DeviceWithPresenceSchema) {}
export class DeviceListDto extends createZodDto(z.array(DeviceWithPresenceSchema)) {}
export class BrowserInstallationsDto extends createZodDto(BrowserInstallationsSchema) {}
