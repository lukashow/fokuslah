import {
  BrowserInstallationsSchema,
  DeviceSchema,
  DeviceWithPresenceSchema,
  RegisterDeviceSchema,
  UpdateDeviceSchema,
  type RegisterDeviceInput,
  type UpdateDeviceInput,
} from '@fokuslah/schemas';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

// RegisterDeviceSchema is a discriminated union; createZodDto requires an object
// type with statically known members. We attach the schema + isZodDto manually.
export class RegisterDeviceDto {
  static isZodDto = true as const;
  static schema = RegisterDeviceSchema;

  static create(input: unknown): RegisterDeviceInput {
    return RegisterDeviceSchema.parse(input);
  }
}

export class UpdateDeviceDto extends createZodDto(UpdateDeviceSchema) {}
export class DeviceDto extends createZodDto(DeviceSchema) {}
export class DeviceWithPresenceDto extends createZodDto(DeviceWithPresenceSchema) {}
export class DeviceListDto extends createZodDto(z.array(DeviceWithPresenceSchema)) {}
export class BrowserInstallationsDto extends createZodDto(BrowserInstallationsSchema) {}
