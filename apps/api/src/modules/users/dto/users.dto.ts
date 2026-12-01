import {
  ChangePasswordSchema,
  ConsentSchema,
  ConsentTypeParamSchema,
  GoalsSchema,
  MeSchema,
  OnboardingStepSchema,
  UpdateGoalsSchema,
  UpdateMeSchema,
  UpdateUserPreferencesSchema,
  UserPreferencesSchema,
} from '@fokuslah/schemas';
import { createZodDto } from 'nestjs-zod';

export class MeDto extends createZodDto(MeSchema) {}
export class UpdateMeDto extends createZodDto(UpdateMeSchema) {}
export class UserPreferencesDto extends createZodDto(UserPreferencesSchema) {}
export class UpdatePreferencesDto extends createZodDto(UpdateUserPreferencesSchema) {}
export class GoalsDto extends createZodDto(GoalsSchema) {}
export class UpdateGoalsDto extends createZodDto(UpdateGoalsSchema) {}
export class OnboardingStepDto extends createZodDto(OnboardingStepSchema) {}
export class ConsentDto extends createZodDto(ConsentSchema) {}
export class ConsentTypeParamDto extends createZodDto(ConsentTypeParamSchema) {}
export class ChangePasswordDto extends createZodDto(ChangePasswordSchema) {}
