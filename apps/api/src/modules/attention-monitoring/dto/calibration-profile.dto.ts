import {
  CalibrationProfileSchema,
  CreateCalibrationProfileSchema,
  IdParamSchema,
  UpdateCalibrationProfileSchema,
} from '@fokuslah/schemas';
import { createZodDto } from 'nestjs-zod';

export class CalibrationProfileDto extends createZodDto(CalibrationProfileSchema) {}
export class CreateCalibrationProfileDto extends createZodDto(CreateCalibrationProfileSchema) {}
export class UpdateCalibrationProfileDto extends createZodDto(UpdateCalibrationProfileSchema) {}
export class ProfileIdParamDto extends createZodDto(IdParamSchema) {}
