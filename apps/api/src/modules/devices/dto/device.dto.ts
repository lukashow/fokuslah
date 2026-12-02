import { BrowserInstallationsSchema, DeviceSchema, RegisterDeviceSchema } from '@fokuslah/schemas';
import { createZodDto } from 'nestjs-zod';

export class RegisterDeviceDto extends createZodDto(RegisterDeviceSchema) {}
export class DeviceDto extends createZodDto(DeviceSchema) {}
export class BrowserInstallationsDto extends createZodDto(BrowserInstallationsSchema) {}
