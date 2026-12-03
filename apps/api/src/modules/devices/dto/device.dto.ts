import {
  BrowserInstallationsSchema,
  DeviceSchema,
  DeviceWithPresenceSchema,
  RegisterDeviceSchema,
  UpdateDeviceSchema,
  type RegisterDeviceInput,
} from '@fokuslah/schemas';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

// RegisterDeviceSchema is a discriminated union (web extension vs Android), so
// createZodDto cannot infer an object type. The static schema/create members are
// used by the validation layer; the class itself is bound via @Body() in the controller.
// eslint-disable-next-line @typescript-eslint/no-extraneous-class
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
